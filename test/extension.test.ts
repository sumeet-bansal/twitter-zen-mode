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

/** Labels of the buttons a post shows. */
function buttons(post: string): Promise<string[]> {
  return page.evaluate(
    (selector) =>
      [...document.querySelectorAll<HTMLElement>(`${selector} button`)]
        .filter((button) => button.checkVisibility())
        .map((button) => button.ariaLabel ?? button.textContent.trim()),
    post,
  );
}

/** Waits for a drawer to be visible, or not. */
function untilShown(testId: string, expected: boolean): Promise<unknown> {
  return page.waitForFunction(
    ([id, state]) =>
      document
        .querySelector(`[data-testid="${id}"]`)
        ?.checkVisibility({ visibilityProperty: true, opacityProperty: true }) === state,
    [testId, expected] as const,
  );
}

describe("Grok icons on posts", () => {
  const POSTS = ["#icon-by-label", "#icon-by-name", "#icon-by-outline"];

  test("are hidden without a gap, leaving every other button", async () => {
    page = await harness.open("/home");
    expect(await Promise.all(POSTS.map(buttons))).toEqual([
      ["Subscribe", "…"],
      ["Subscribe", "…"],
      ["Subscribe", "…", "Show original", "Reply"],
    ]);
    const gaps = await page.evaluate(
      (posts) =>
        posts.map((post) => {
          const [subscribe, menu] = [":first-child", '[data-testid="caret"]'].map((button) =>
            document.querySelector(`${post} .post-header > ${button}`)?.getBoundingClientRect(),
          );
          return Math.round((menu?.left ?? 0) - (subscribe?.right ?? 0));
        }),
      POSTS,
    );
    expect(gaps).toEqual([8, 8, 8]);
  });

  test("are back with zen off", async () => {
    page = await harness.open("/home");
    await page.keyboard.press("z");
    await waitForZen(page, false);
    expect(await Promise.all(POSTS.map(buttons))).toEqual([
      ["Subscribe", "Grok actions", "…"],
      ["Subscribe", "Acciones de Grok", "…"],
      ["Subscribe", "Acciones de Grok", "…", "Show original", "Reply"],
    ]);
  });
});

describe.each([
  { drawer: "GrokDrawer", other: "chat-drawer-root" },
  { drawer: "chat-drawer-root", other: "GrokDrawer" },
])("$drawer", ({ drawer, other }) => {
  const box = `[data-testid="${drawer}"] input`;

  /** Calls one of the fixture's window.*Drawer functions. */
  function act(action: "setDrawer" | "mountDrawer" | "unmountDrawer", open: boolean) {
    return page.evaluate(([name, id, state]) => Reflect.get(window, name)(id, state), [
      action,
      drawer,
      open,
    ] as const);
  }

  test("shows while open, on its own, and takes focus", async () => {
    page = await harness.open("/home");
    await act("setDrawer", true);
    await untilShown(drawer, true);
    expect(await isShown(page, `[data-testid="${other}"]`)).toBe(false);
    await page.click(box);
    await page.keyboard.type("zf");
    expect(await page.inputValue(box)).toBe("zf");

    await act("setDrawer", false);
    await untilShown(drawer, false);
  });

  test("stays shown when zen turns on around it", async () => {
    page = await harness.open("/home");
    await page.keyboard.press("z");
    await waitForZen(page, false);
    await act("setDrawer", true);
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
    await act("mountDrawer", true);
    await untilShown(drawer, true);
    await act("mountDrawer", false);
    await untilShown(drawer, false);
    await act("setDrawer", true);
    await untilShown(drawer, true);
    await act("unmountDrawer", false);
    await untilShown(drawer, false);
    await act("mountDrawer", true);
    await untilShown(drawer, true);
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
