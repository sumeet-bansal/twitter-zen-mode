/**
 * Live smoke test: loads the built extension into Chromium, signs in to x.com with your Chrome profile's
 * session cookies (auth_token and ct0 only, read through the macOS keychain, never printed),
 * and checks the extension's selectors and shortcuts against the real site. Read-only: it
 * presses shortcuts, switches tabs and opens the Grok window from its launcher, nothing that posts,
 * follows or sends a prompt. It never opens Chat: in a browser new to the account, Twitter then asks
 * for approval on the account's other devices.
 *
 * Run after X ships a redesign or before a store release: `bun run smoke:live`.
 * Screenshots land in artifacts/smoke/.
 */
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getCookies } from "@steipete/sweet-cookie";
import { chromium, type Page } from "playwright-core";
import * as z from "zod/mini";
import { Selectors } from "../src/content/dom";
import { placesPaintedAfter } from "../test/drawers";

const root = join(import.meta.dir, "..");
const dist = join(root, "dist/twitter-zen-mode");
const shots = join(root, "artifacts/smoke");
mkdirSync(shots, { recursive: true });

const { cookies } = await getCookies({
  url: "https://x.com/",
  origins: ["https://x.com/"],
  names: ["auth_token", "ct0"],
  browsers: ["chrome"],
  mode: "merge",
});
const cookie = (name: string) => cookies.find((c) => c.name === name)?.value;
const authToken = cookie("auth_token");
const ct0 = cookie("ct0");
if (!authToken || !ct0) throw new Error("No x.com session in the Chrome default profile");

const userDataDir = mkdtempSync(join(tmpdir(), "twitter-zen-mode-smoke-"));
const context = await chromium.launchPersistentContext(userDataDir, {
  channel: "chromium",
  headless: true,
  reducedMotion: "reduce",
  viewport: { width: 1280, height: 800 },
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
await context.addCookies([
  {
    name: "auth_token",
    value: authToken,
    domain: ".x.com",
    path: "/",
    secure: true,
    httpOnly: true,
  },
  { name: "ct0", value: ct0, domain: ".x.com", path: "/", secure: true },
]);

const failures: string[] = [];
function check(name: string, ok: boolean): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) failures.push(name);
}

function shown(page: Page, selector: string): Promise<boolean> {
  return page.evaluate(
    (sel) =>
      document
        .querySelector(sel)
        ?.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ?? false,
    selector,
  );
}

async function checkShown(
  page: Page,
  label: string,
  expected: boolean,
  selectors: string[],
): Promise<void> {
  const results = await Promise.all(selectors.map((selector) => shown(page, selector)));
  selectors.forEach((selector, i) => check(`${label}: ${selector}`, results[i] === expected));
}

function tabs(page: Page): Promise<{ label: string; shown: boolean; selected: boolean }[]> {
  return page.evaluate(() =>
    [
      ...document.querySelectorAll(
        '[data-testid="primaryColumn"] [data-testid="ScrollSnap-List"] > div > [role="tab"]',
      ),
    ].map((tab) => ({
      label: tab.textContent ?? "",
      shown: tab.checkVisibility(),
      selected: tab.getAttribute("aria-selected") === "true",
    })),
  );
}

/** Presses z, which the page ignores while a text box has focus. */
async function pressZ(page: Page): Promise<void> {
  await page.evaluate(() => document.querySelector<HTMLElement>(":focus")?.blur());
  await page.keyboard.press("z");
  await page.waitForTimeout(500);
}

/** The buttons each post shows, by a name that holds none of the post's text. */
function postButtons(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("article button")]
      .filter((button) =>
        button.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
      )
      .map((button) => {
        const isGrok = button.matches(
          '[aria-label="Grok actions"], :has(svg[data-icon="icon-logo-grok"])',
        );
        return isGrok ? "Grok" : (button.dataset["testid"] ?? "unnamed");
      }),
  );
}

/** Prints each drawer's elements, from its slot to its body, without any text. */
async function printDrawers(page: Page, state: string): Promise<void> {
  const lines = await page.evaluate(
    (bodies) =>
      bodies.flatMap((selector) => {
        const path = (element: Element | null, left: number): Element[] =>
          element && left > 0 ? [...path(element.parentElement, left - 1), element] : [];
        return path(document.querySelector(selector), 5).map((element) => {
          const { left, top, width, height, bottom } = element.getBoundingClientRect();
          const box = [left, top, width, height, bottom].map(Math.round).join(" ");
          const name = `${element.tagName.toLowerCase()} ${element.getAttribute("data-testid") ?? "-"}`;
          return `${name} ${getComputedStyle(element).position} ${box}`;
        });
      }),
    [Selectors.grokDrawerBody, Selectors.chatDrawerBody],
  );
  console.log([`      ${state}: left top width height bottom`, ...lines].join("\n        "));
}

/** The bottom edges of the Grok and Chat drawers. */
function bottoms(page: Page): Promise<number[]> {
  return page.evaluate(
    (selectors) =>
      selectors.map((selector) =>
        Math.round(document.querySelector(selector)?.getBoundingClientRect().bottom ?? NaN),
      ),
    [Selectors.grokDrawer, Selectors.chatDrawer],
  );
}

/** Opens a menu in the Grok window, measures where it is from its button, and closes it. */
async function menuPlace(page: Page): Promise<string | undefined> {
  const button = page.locator(`${Selectors.grokDrawer} button[aria-haspopup="menu"]`).last();
  await button.click({ timeout: 5_000 }).catch(() => {});
  await page.waitForTimeout(500);
  const menu = await page
    .locator('[role="menu"]')
    .last()
    .boundingBox({ timeout: 2_000 })
    .catch(() => null);
  const from = await button.boundingBox({ timeout: 2_000 }).catch(() => null);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  if (!menu || !from) return undefined;
  return `${Math.round(menu.x - from.x)}, ${Math.round(menu.y - from.y)}`;
}

/** From zen off: opens the Grok window before zen turns on, and then while it is on. */
async function checkGrokWindow(page: Page): Promise<void> {
  const width = (body: string) =>
    page.evaluate((sel) => document.querySelector(sel)?.getBoundingClientRect().width ?? 0, body);
  const closed = await Promise.all([Selectors.grokDrawerBody, Selectors.chatDrawerBody].map(width));
  check(
    `closed drawers are launchers (${closed.join("px, ")}px)`,
    closed.every((each) => each > 0 && each < 100),
  );
  await printDrawers(page, "closed");
  await page.locator(`${Selectors.grokDrawer} button`).first().click({ timeout: 5_000 });
  await page.waitForTimeout(1_500);
  const open = await width(Selectors.grokDrawerBody);
  check(`open Grok drawer is a window (${open}px)`, open > 100);
  await printDrawers(page, "Grok open, zen off");
  const own = await bottoms(page);
  const menu = await menuPlace(page);

  await pressZ(page);
  check("open Grok window stays shown in zen", await shown(page, Selectors.grokDrawer));
  check("Chat launcher is hidden beside it", !(await shown(page, Selectors.chatDrawer)));
  await printDrawers(page, "Grok open, zen on");
  const [grok, chat] = await bottoms(page);
  check(`Grok window ends where the Chat launcher does (${own[0]} → ${grok})`, grok === chat);
  await page.screenshot({ path: join(shots, "4-grok-open.png") });
  const zenMenu = await menuPlace(page);
  check(
    `its menu opens in the same place (${menu} → ${zenMenu})`,
    menu !== undefined && menu === zenMenu,
  );

  await page.setViewportSize({ width: 1280, height: 1100 });
  await page.waitForTimeout(500);
  const [tallGrok, tallChat] = await bottoms(page);
  check(`and in a taller window (${tallGrok}, ${tallChat})`, tallGrok === tallChat);
  await page.screenshot({ path: join(shots, "5-grok-open-tall.png") });
  await page.setViewportSize({ width: 1280, height: 800 });
  await pressZ(page);
  check("zen off returns it to Twitter's place", String(await bottoms(page)) === String(own));

  const close = page.locator(`${Selectors.grokDrawer} button[aria-label="Collapse"]`);
  await close.click({ timeout: 5_000 });
  await page.waitForTimeout(1_000);
  await pressZ(page);
  await checkShown(page, "hidden once closed", false, [Selectors.grokDrawer, Selectors.chatDrawer]);
  const launcher = `document.querySelector('${Selectors.grokDrawer} button').click()`;
  const places = z
    .array(z.number())
    .parse(await page.evaluate(placesPaintedAfter(launcher, 1_500)));
  const end = 800 - ((await bottoms(page))[1] ?? NaN);
  check(
    `Grok opened in zen is only painted ${end}px from the bottom (${places.join()})`,
    places.length === 1 && places[0] === end,
  );
  await page.screenshot({ path: join(shots, "6-grok-opened-in-zen.png") });
  await close.click({ timeout: 5_000 });
  await page.waitForTimeout(1_000);
  await pressZ(page);
}

try {
  const page = await context.newPage();
  await page.goto("https://x.com/home");
  await page.waitForSelector('[data-testid="ScrollSnap-List"] [role="tab"]', { timeout: 30_000 });
  await page.waitForSelector('[data-testid="GrokDrawer"]', { timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(2_000);
  await page.screenshot({ path: join(shots, "1-zen-on.png") });

  check(
    "zen is on by default",
    await page.evaluate(() => document.documentElement.hasAttribute("data-xzen")),
  );
  check(
    "X sets data-theme on <html>",
    await page.evaluate(() => document.documentElement.hasAttribute("data-theme")),
  );
  check(
    "left column holds the nav and Post button",
    await page.evaluate(() =>
      Boolean(
        document.querySelector(
          'header[role="banner"] nav[aria-label] ~ * [data-testid="SideNav_NewTweet_Button"], header[role="banner"] [data-testid="SideNav_NewTweet_Button"]',
        ),
      ),
    ),
  );
  await checkShown(page, "hidden", false, [
    'header[role="banner"]',
    '[data-testid="sidebarColumn"]',
    '[data-testid="GrokDrawer"]',
    '[data-testid="chat-drawer-root"]',
    'button[aria-label="Manage timelines"]',
  ]);
  const zenTabs = await tabs(page);
  check(
    "For you and Following shown",
    zenTabs.slice(0, 2).every((t) => t.shown),
  );
  check(
    `pinned tabs hidden (${
      zenTabs
        .slice(2)
        .map((t) => t.label)
        .join(", ") || "none pinned"
    })`,
    zenTabs.slice(2).every((t) => !t.shown),
  );

  const startedOn = zenTabs.find((t) => t.selected)?.label;
  await page.keyboard.press("f");
  await page.waitForTimeout(800);
  const flipped = (await tabs(page)).find((t) => t.selected)?.label;
  check(`f flips the timeline (${startedOn} → ${flipped})`, flipped !== startedOn);
  await page.keyboard.press("f");
  await page.waitForTimeout(800);

  await page.keyboard.press("/");
  await page.waitForTimeout(500);
  check(
    "/ focuses sidebar search",
    await page.evaluate(
      () => document.activeElement?.getAttribute("data-testid") === "SearchBox_Search_Input",
    ),
  );
  check(
    "search form shown during peek",
    await shown(page, '[data-testid="sidebarColumn"] form[role="search"]'),
  );
  check(
    "rest of sidebar stays hidden during peek",
    await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          '[data-testid="sidebarColumn"] section, [data-testid="sidebarColumn"] aside',
        ),
      ].every((el) => !el.checkVisibility({ visibilityProperty: true })),
    ),
  );
  await page.screenshot({ path: join(shots, "2-search-peek.png") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check(
    "Escape ends the peek",
    !(await shown(page, '[data-testid="sidebarColumn"] form[role="search"]')),
  );

  await page.keyboard.press("z");
  await page.waitForTimeout(500);
  check(
    "z turns zen off",
    await page.evaluate(() => !document.documentElement.hasAttribute("data-xzen")),
  );
  await checkShown(page, "restored", true, [
    'header[role="banner"]',
    '[data-testid="sidebarColumn"]',
    '[data-testid="GrokDrawer"]',
    '[data-testid="chat-drawer-root"]',
  ]);
  check(
    "pinned tabs restored",
    (await tabs(page)).every((t) => t.shown),
  );
  await page.screenshot({ path: join(shots, "3-zen-off.png") });

  const buttons = await postButtons(page);
  await pressZ(page);
  const zenButtons = await postButtons(page);
  check(
    `posts keep their ${buttons.length} buttons in zen, Grok's included`,
    buttons.includes("Grok") && String(zenButtons) === String(buttons),
  );
  await pressZ(page);

  await checkGrokWindow(page);
} finally {
  await context.close();
  rmSync(userDataDir, { recursive: true, force: true });
}

console.log(
  failures.length === 0
    ? "\nAll live checks passed."
    : `\n${failures.length} live check(s) failed.`,
);
process.exit(failures.length === 0 ? 0 : 1);
