import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  setDefaultTimeout,
  test,
} from "bun:test";
import type { Page } from "playwright-core";
import * as z from "zod/mini";
import { placesPaintedAfter, RESTING_BOTTOMS } from "./drawers";
import { isShown, isZen, launch, pageKeys, selectedTab, waitForZen, type Harness } from "./harness";

// Longer than the limits inside launch and the waits, so that those fail first and clean up.
setDefaultTimeout(60_000);

const ZEN_HIDDEN = [
  'header[role="banner"]',
  '[data-testid="sidebarColumn"]',
  '[data-testid="GrokDrawer"]',
  '[data-testid="chat-drawer-root"]',
];

let harness: Harness;
let page: Page;

beforeAll(async () => {
  harness = await launch();
});

afterEach(async () => {
  await page?.close();
  await harness?.worker.evaluate(() => chrome.storage.local.clear());
});

afterAll(async () => {
  await harness?.close();
});

function tabShown(label: string): Promise<boolean> {
  return page.evaluate((text) => {
    const tab = [...document.querySelectorAll('#tablist [role="tab"]')].find(
      (el) => el.textContent === text,
    );
    if (!tab) throw new Error(`No tab ${text}`);
    return tab.checkVisibility();
  }, label);
}

describe("zen mode", () => {
  test("is on by default and hides the sidebars, floating buttons, and pinned tabs", async () => {
    page = await harness.open("/home");
    expect(await isZen(page)).toBe(true);
    expect(await Promise.all(ZEN_HIDDEN.map((sel) => isShown(page, sel)))).toEqual(
      ZEN_HIDDEN.map(() => false),
    );
    expect(await isShown(page, "#manage-timelines")).toBe(false);
    expect(await tabShown("For you")).toBe(true);
    expect(await tabShown("Following")).toBe(true);
    expect(await tabShown("NFL")).toBe(false);
    expect(await tabShown("NBA")).toBe(false);
    expect(await isShown(page, '[data-testid="primaryColumn"]')).toBe(true);
  });

  test("off restores the page exactly", async () => {
    page = await harness.open("/home");
    await page.keyboard.press("z");
    await waitForZen(page, false);
    expect(await Promise.all(ZEN_HIDDEN.map((sel) => isShown(page, sel)))).toEqual(
      ZEN_HIDDEN.map(() => true),
    );
    expect(await isShown(page, "#manage-timelines")).toBe(true);
    expect(await tabShown("NFL")).toBe(true);
  });

  test("leaves tabs on other pages alone, following in-app navigation", async () => {
    page = await harness.open("/someone");
    expect(await tabShown("Articles")).toBe(true);
    expect(await tabShown("Media")).toBe(true);

    await page.click("#to-home");
    await page.waitForFunction(() => document.documentElement.hasAttribute("data-xzen-home"));
    expect(await tabShown("NFL")).toBe(false);

    await page.click("#to-profile");
    await page.waitForFunction(() => !document.documentElement.hasAttribute("data-xzen-home"));
    expect(await tabShown("Media")).toBe(true);
  });

  test("persists across reloads and syncs to other tabs", async () => {
    page = await harness.open("/home");
    const other = await harness.open("/home");
    await page.keyboard.press("z");
    await waitForZen(other, false);
    await other.close();

    await page.reload();
    await page.waitForSelector("#xzen-toggle");
    expect(await isZen(page)).toBe(false);
  });

  test("follows a write from the extension's service worker (the toolbar button path)", async () => {
    page = await harness.open("/home");
    await harness.worker.evaluate(() => chrome.storage.local.set({ zen: false }));
    await waitForZen(page, false);
  });

  test("the tree button toggles and reports its state", async () => {
    page = await harness.open("/home");
    expect(await page.getAttribute("#xzen-toggle", "aria-pressed")).toBe("true");
    await page.click("#xzen-toggle");
    await waitForZen(page, false);
    expect(await page.getAttribute("#xzen-toggle", "aria-pressed")).toBe("false");
  });
});

test("posts keep every button in zen mode", async () => {
  page = await harness.open("/home");
  const buttons = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("#post button")].map((button) => [
      button.ariaLabel ?? button.textContent.trim(),
      button.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
    ]),
  );
  expect(await isZen(page)).toBe(true);
  expect(buttons).toEqual([
    ["Subscribe", true],
    ["Grok actions", true],
    ["…", true],
    ["Reply", true],
  ]);
});

/** Waits for a drawer to be visible, or not. */
function untilShown(testId: string, expected: boolean): Promise<unknown> {
  return page.waitForFunction(
    ([id, state]) =>
      (document
        .querySelector(`[data-testid="${id}"]`)
        ?.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ?? false) === state,
    [testId, expected] as const,
  );
}

/** Calls one of the fixture's window.*Drawer functions. */
function act(
  action: "setDrawer" | "showDrawer" | "mountDrawer" | "unmountDrawer",
  drawer: string,
  open?: boolean,
) {
  return page.evaluate(([name, id, state]) => Reflect.get(window, name)(id, state), [
    action,
    drawer,
    open,
  ] as const);
}

describe.each([
  { drawer: "GrokDrawer", other: "chat-drawer-root" },
  { drawer: "chat-drawer-root", other: "GrokDrawer" },
])("$drawer", ({ drawer, other }) => {
  const box = `[data-testid="${drawer}"] input`;

  test("shows while open, on its own, and takes focus", async () => {
    page = await harness.open("/home");
    await act("setDrawer", drawer, true);
    await untilShown(drawer, true);
    expect(await isShown(page, `[data-testid="${other}"]`)).toBe(false);
    await page.click(box);
    await page.keyboard.type("zf");
    expect(await page.inputValue(box)).toBe("zf");

    await act("setDrawer", drawer, false);
    await untilShown(drawer, false);
  });

  test("stays shown when zen turns on around it", async () => {
    page = await harness.open("/home");
    await page.keyboard.press("z");
    await waitForZen(page, false);
    await act("setDrawer", drawer, true);
    await page.waitForFunction(
      () =>
        document.querySelectorAll("html[data-xzen-grok-open], html[data-xzen-chat-open]").length,
    );
    await page.keyboard.press("z");
    await waitForZen(page, true);
    expect(await isShown(page, `[data-testid="${drawer}"]`)).toBe(true);
    expect(await isShown(page, `[data-testid="${other}"]`)).toBe(false);
  });

  test("is followed when X removes and replaces it", async () => {
    page = await harness.open("/home");
    await act("mountDrawer", drawer, true);
    await untilShown(drawer, true);
    await act("mountDrawer", drawer, false);
    await untilShown(drawer, false);
    await act("setDrawer", drawer, true);
    await untilShown(drawer, true);
    await act("unmountDrawer", drawer);
    await untilShown(drawer, false);
    await act("mountDrawer", drawer, true);
    await untilShown(drawer, true);
  });
});

describe("an open Grok window in zen mode", () => {
  const Places = z.array(z.number());

  /** Distances from the window's bottom edge to the Grok and Chat drawers', once both rest. */
  async function bottoms(): Promise<number[]> {
    return Places.parse(await page.evaluate(RESTING_BOTTOMS));
  }

  test("ends where the hidden Chat button does, and elsewhere is where Twitter has it", async () => {
    page = await harness.open("/home");
    await act("setDrawer", "GrokDrawer", true);
    expect(await bottoms()).toEqual([12, 12]);

    await page.keyboard.press("z");
    await waitForZen(page, false);
    expect(await bottoms()).toEqual([87, 12]);
    await act("mountDrawer", "GrokDrawer", true);
    expect(await bottoms()).toEqual([87, 12]);
    await page.keyboard.press("z");
    await waitForZen(page, true);
    expect(await bottoms()).toEqual([12, 12]);

    await act("setDrawer", "GrokDrawer", false);
    await untilShown("GrokDrawer", false);
    expect(await bottoms()).toEqual([87, 12]);
  });

  test("leaves an open Chat window alone, and is not moved over one", async () => {
    page = await harness.open("/home");
    await act("setDrawer", "chat-drawer-root", true);
    await untilShown("chat-drawer-root", true);
    expect(await bottoms()).toEqual([560, 20]);
    await act("showDrawer", "GrokDrawer", true);
    await untilShown("GrokDrawer", true);
    expect(await bottoms()).toEqual([560, 20]);
  });

  test("follows a change in the page's layout that leaves its size alone", async () => {
    page = await harness.open("/home");
    await act("setDrawer", "GrokDrawer", true);
    expect(await bottoms()).toEqual([12, 12]);
    await page.setViewportSize({ width: 900, height: 700 });
    await page.waitForFunction(() => innerWidth === 900);
    expect(await bottoms()).toEqual([12, 12]);
    await page.keyboard.press("z");
    await waitForZen(page, false);
    expect(await bottoms()).toEqual([97, 12]);
  });

  test("is painted only in its final place as it opens, over an open Chat window too", async () => {
    page = await harness.open("/home");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const open = placesPaintedAfter('setDrawer("GrokDrawer", true)');
    expect(Places.parse(await page.evaluate(open))).toEqual([12]);
    await act("setDrawer", "chat-drawer-root", true);
    await bottoms();
    expect(Places.parse(await page.evaluate(open))).toEqual([20]);
  });
});

describe("shortcuts", () => {
  test("z is swallowed so X never sees it", async () => {
    page = await harness.open("/home");
    await page.keyboard.press("z");
    await waitForZen(page, false);
    expect(await pageKeys(page)).toEqual([]);
  });

  test("a quick double z lands back where it started, in the page and in storage", async () => {
    page = await harness.open("/home");
    await page.keyboard.press("z");
    await page.keyboard.press("z");
    expect(await isZen(page)).toBe(true);
    await page.reload();
    await page.waitForSelector("#xzen-toggle");
    expect(await isZen(page)).toBe(true);
  });

  test("are ignored while typing in a post", async () => {
    page = await harness.open("/home");
    await page.click('[data-testid="tweetTextarea_0"]');
    await page.keyboard.type("zf/");
    expect(await page.textContent('[data-testid="tweetTextarea_0"]')).toBe("zf/");
    expect(await isZen(page)).toBe(true);
    expect(await selectedTab(page)).toBe("For you");
  });

  test("are ignored with Ctrl, Meta, or Alt held", async () => {
    page = await harness.open("/home");
    await page.keyboard.press("Meta+z");
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Alt+z");
    expect(await isZen(page)).toBe(true);
  });

  test("f flips between For you and Following, and from a pinned tab goes to Following", async () => {
    page = await harness.open("/home");
    await page.keyboard.press("f");
    expect(await selectedTab(page)).toBe("Following");
    await page.keyboard.press("f");
    expect(await selectedTab(page)).toBe("For you");

    await page.keyboard.press("z");
    await waitForZen(page, false);
    await page.click('#tablist [role="tab"]:text("NBA")');
    await page.keyboard.press("f");
    expect(await selectedTab(page)).toBe("Following");
  });

  test("f passes through to X off the home timeline", async () => {
    page = await harness.open("/someone");
    await page.keyboard.press("f");
    expect(await selectedTab(page)).toBe("Posts");
    expect(await pageKeys(page)).toEqual(["f"]);
  });

  test("f is left to X's video fullscreen while a video player has focus", async () => {
    page = await harness.open("/home");
    await page.focus("#video");
    await page.keyboard.press("f");
    expect(await selectedTab(page)).toBe("For you");
    expect(await pageKeys(page)).toEqual(["f"]);
  });
});

describe("search peek", () => {
  test("/ in zen reveals only the search box and focuses it", async () => {
    page = await harness.open("/home");
    await page.keyboard.press("/");
    expect(await page.evaluate(() => document.activeElement?.getAttribute("data-testid"))).toBe(
      "SearchBox_Search_Input",
    );
    expect(await isShown(page, 'form[role="search"]')).toBe(true);
    expect(await isShown(page, "#typeahead")).toBe(true);
    expect(await isShown(page, "#trends")).toBe(false);
    expect(await isShown(page, 'header[role="banner"]')).toBe(false);

    await page.keyboard.type("cursor");
    expect(await page.inputValue('[data-testid="SearchBox_Search_Input"]')).toBe("cursor");
  });

  test("Escape and clicking away both end the peek", async () => {
    page = await harness.open("/home");
    await page.keyboard.press("/");
    await page.keyboard.press("Escape");
    expect(await isShown(page, 'form[role="search"]')).toBe(false);

    await page.keyboard.press("/");
    expect(await isShown(page, 'form[role="search"]')).toBe(true);
    await page.click('[data-testid="tweetTextarea_0"]');
    expect(await isShown(page, 'form[role="search"]')).toBe(false);
  });

  test("/ is left to X when the search input can't take focus", async () => {
    page = await harness.open("/home");
    await page.evaluate(() => {
      const input = document.querySelector<HTMLInputElement>(
        '[data-testid="SearchBox_Search_Input"]',
      );
      if (input) input.disabled = true;
    });
    await page.keyboard.press("/");
    expect(
      await page.evaluate(() => document.documentElement.hasAttribute("data-xzen-search-peek")),
    ).toBe(false);
    expect(await pageKeys(page)).toEqual(["/"]);
  });

  test("/ outside zen is left to X", async () => {
    page = await harness.open("/home");
    await page.keyboard.press("z");
    await waitForZen(page, false);
    await page.keyboard.press("/");
    expect(await pageKeys(page)).toEqual(["/"]);
  });
});
