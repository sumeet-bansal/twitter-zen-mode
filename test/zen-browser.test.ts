import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  setDefaultTimeout,
  test,
} from "bun:test";
import * as z from "zod/mini";
import { Key, ZenBrowser } from "./zen-browser";

setDefaultTimeout(60_000);

const ZEN_ON = 'document.documentElement.hasAttribute("data-xzen")';
const ZEN_OFF = `!${ZEN_ON}`;
const CHROME = [
  'header[role="banner"]',
  '[data-testid="sidebarColumn"]',
  '[data-testid="GrokDrawer"]',
  '[data-testid="chat-drawer-root"]',
  "#manage-timelines",
];
const SEARCH_FORM = 'form[role="search"]';

let browser: ZenBrowser;

beforeAll(async () => {
  browser = await ZenBrowser.launch();
});

afterEach(async () => {
  await browser?.closeTabs();
  if ((await browser?.toolbarTitle()) !== "Zen mode: off") return;
  await browser.clickToolbarButton();
  await browser.untilToolbarTitle("Zen mode: on");
});

afterAll(async () => {
  await browser?.close();
});

/**
 * Waits for the page in front to show zen on or off, and for the toolbar title to agree. The title
 * follows the saved state, so the change has then reached every tab the next step or test opens.
 */
async function settled(state: typeof ZEN_ON | typeof ZEN_OFF): Promise<void> {
  await browser.until(state);
  await browser.untilToolbarTitle(state === ZEN_ON ? "Zen mode: on" : "Zen mode: off");
}

/** Which of the elements a user can see: rendered, visible, and not faded out. */
function shown(selectors: readonly string[]): Promise<string[]> {
  return browser.page(
    `${JSON.stringify(selectors)}.filter((selector) => document.querySelector(selector)
      .checkVisibility({ visibilityProperty: true, opacityProperty: true }))`,
    z.array(z.string()),
  );
}

function shownTabs(): Promise<string[]> {
  return browser.page(
    `[...document.querySelectorAll('#tablist [role="tab"]')]
      .filter((tab) => tab.checkVisibility()).map((tab) => tab.textContent)`,
    z.array(z.string()),
  );
}

function selectedTab(): Promise<string> {
  return browser.page(
    `document.querySelector('#tablist [aria-selected="true"]').textContent`,
    z.string(),
  );
}

/** Keys whose keydown reached X's page scripts, as recorded by the fixture. */
function pageKeys(): Promise<string[]> {
  return browser.page("window.pageKeys", z.array(z.string()));
}

describe("zen mode in the Zen browser", () => {
  test("is on by default and hides the sidebars, floating buttons, and pinned tabs", async () => {
    await browser.open("/home");
    expect(await shown([...CHROME, '[data-testid="primaryColumn"]'])).toEqual([
      '[data-testid="primaryColumn"]',
    ]);
    expect(await shownTabs()).toEqual(["For you", "Following"]);
  });

  test("z turns it off, restoring the page, without X seeing the key", async () => {
    await browser.open("/home");
    await browser.press("z");
    await settled(ZEN_OFF);
    expect(await shown(CHROME)).toEqual(CHROME);
    expect(await shownTabs()).toEqual(["For you", "Following", "NFL", "NBA"]);
    expect(await pageKeys()).toEqual([]);
  });

  test("leaves tabs on other pages alone, following in-app navigation", async () => {
    await browser.open("/example");
    expect(await shownTabs()).toContain("Media");
    await browser.click("#to-home");
    await browser.until('document.documentElement.hasAttribute("data-xzen-home")');
    expect(await shownTabs()).toEqual(["For you", "Following"]);
    await browser.click("#to-profile");
    await browser.until('!document.documentElement.hasAttribute("data-xzen-home")');
    expect(await shownTabs()).toContain("Media");
  });

  test("the toolbar button toggles every open X tab and says which state is on", async () => {
    const first = await browser.open("/home");
    const second = await browser.open("/example");
    await browser.clickToolbarButton();
    await settled(ZEN_OFF);
    await browser.show(first);
    await settled(ZEN_OFF);
    expect(await browser.toolbarTitle()).toBe("Zen mode: off");
    await browser.clickToolbarButton();
    await settled(ZEN_ON);
    await browser.show(second);
    await settled(ZEN_ON);
    expect(await browser.toolbarTitle()).toBe("Zen mode: on");
  });

  test("the tree button toggles and reports its state", async () => {
    await browser.open("/home");
    const pressed = `document.querySelector("#xzen-toggle").getAttribute("aria-pressed")`;
    expect(await browser.page(pressed, z.string())).toBe("true");
    await browser.click("#xzen-toggle");
    await settled(ZEN_OFF);
    expect(await browser.page(pressed, z.string())).toBe("false");
  });

  test("stays off in other tabs, after a reload, and after the browser restarts", async () => {
    const first = await browser.open("/home");
    await browser.open("/home");
    await browser.press("z");
    await settled(ZEN_OFF);
    await browser.show(first);
    await settled(ZEN_OFF);
    await browser.reload();
    expect(await browser.page(ZEN_OFF, z.boolean())).toBe(true);

    await browser.restart();
    await browser.open("/home");
    expect(await browser.page(ZEN_OFF, z.boolean())).toBe(true);
    await browser.stopBackground();
    await browser.clickToolbarButton();
    await settled(ZEN_ON);
  });
});

describe("Grok and Chat in the Zen browser", () => {
  const postButtons = `[...document.querySelectorAll("article[id] button")]
    .filter((button) => button.checkVisibility())
    .map((button) => button.ariaLabel ?? button.textContent.trim())`;
  const kept = ["Subscribe", "…", "Subscribe", "…", "Subscribe", "…", "Show original", "Reply"];

  test("the Grok icon on posts is hidden without a gap, and back with zen off", async () => {
    await browser.open("/home");
    expect(await browser.page(postButtons, z.array(z.string()))).toEqual(kept);
    const gaps = `[...document.querySelectorAll(".post-header")].map((header) => Math.round(
      header.lastElementChild.getBoundingClientRect().left -
      header.firstElementChild.getBoundingClientRect().right))`;
    expect(await browser.page(gaps, z.array(z.number()))).toEqual([8, 8, 8]);

    await browser.press("z");
    await settled(ZEN_OFF);
    expect(await browser.page(postButtons, z.array(z.string()))).toHaveLength(kept.length + 3);
  });

  test.each([
    ["GrokDrawer", "chat-drawer-root"],
    ["chat-drawer-root", "GrokDrawer"],
  ])("%s shows only while open, through replacement and zen turning on", async (id, otherId) => {
    const drawer = `[data-testid="${id}"]`;
    const other = `[data-testid="${otherId}"]`;
    const visible = `document.querySelector('${drawer}')
      .checkVisibility({ visibilityProperty: true, opacityProperty: true })`;
    const act = (call: string) => browser.page(`window.${call}`, z.unknown());

    await browser.open("/home");
    await act(`setDrawer("${id}", true)`);
    await browser.until(visible);
    expect(await shown([drawer, other])).toEqual([drawer]);
    await browser.click(`${drawer} input`);
    await browser.type("zf");
    expect(await browser.page("document.activeElement.value", z.string())).toBe("zf");
    await act(`setDrawer("${id}", false)`);
    await browser.until(`!${visible}`);

    await act(`mountDrawer("${id}", true)`);
    await browser.until(visible);
    await act(`mountDrawer("${id}", false)`);
    await browser.until(`!${visible}`);
    await act(`mountDrawer("${id}", true)`);
    await browser.until(visible);
    await act(`unmountDrawer("${id}")`);
    await browser.until(`!${visible}`);

    await browser.press("z");
    await settled(ZEN_OFF);
    await act(`mountDrawer("${id}", true)`);
    await browser.until(
      `document.querySelector("html[data-xzen-grok-open], html[data-xzen-chat-open]") !== null`,
    );
    await browser.press("z");
    await settled(ZEN_ON);
    expect(await shown([drawer, other])).toEqual([drawer]);
  });
});

describe("shortcuts in the Zen browser", () => {
  test("f flips between For you and Following, and from a pinned tab goes to Following", async () => {
    await browser.open("/home");
    await browser.press("f");
    expect(await selectedTab()).toBe("Following");
    await browser.press("f");
    expect(await selectedTab()).toBe("For you");
    await browser.press("z");
    await settled(ZEN_OFF);
    await browser.click('#tablist > :nth-child(4) [role="tab"]');
    expect(await selectedTab()).toBe("NBA");
    await browser.press("f");
    expect(await selectedTab()).toBe("Following");
  });

  test("f is left to X off the home timeline and while a video has focus", async () => {
    await browser.open("/example");
    await browser.press("f");
    expect(await selectedTab()).toBe("Posts");
    expect(await pageKeys()).toEqual(["f"]);
    await browser.open("/home");
    await browser.page(`document.querySelector("#video").focus()`, z.unknown());
    await browser.press("f");
    expect(await selectedTab()).toBe("For you");
    expect(await pageKeys()).toEqual(["f"]);
  });

  test("are ignored while typing and with Ctrl or Alt held", async () => {
    await browser.open("/home");
    await browser.press(Key.Control, "z");
    await browser.press(Key.Alt, "z");
    await browser.click('[data-testid="tweetTextarea_0"]');
    await browser.type("zf/");
    const post = `document.querySelector('[data-testid="tweetTextarea_0"]').textContent`;
    expect(await browser.page(post, z.string())).toBe("zf/");
    expect(await browser.page(ZEN_ON, z.boolean())).toBe(true);
    expect(await selectedTab()).toBe("For you");
  });

  test("/ reveals only the search box, and Escape or clicking away hides it again", async () => {
    await browser.open("/home");
    await browser.press("/");
    expect(await shown([SEARCH_FORM, "#typeahead", "#trends", CHROME[0] ?? ""])).toEqual([
      SEARCH_FORM,
      "#typeahead",
    ]);
    await browser.type("cursor");
    expect(await browser.page("document.activeElement.value", z.string())).toBe("cursor");
    await browser.press(Key.Escape);
    expect(await shown([SEARCH_FORM])).toEqual([]);

    await browser.press("/");
    expect(await shown([SEARCH_FORM])).toEqual([SEARCH_FORM]);
    await browser.click('[data-testid="tweetTextarea_0"]');
    expect(await shown([SEARCH_FORM])).toEqual([]);
  });

  test("/ outside zen is left to X", async () => {
    await browser.open("/home");
    await browser.press("z");
    await settled(ZEN_OFF);
    await browser.press("/");
    expect(await pageKeys()).toEqual(["/"]);
  });
});
