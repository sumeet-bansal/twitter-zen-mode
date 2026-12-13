/**
 * Live smoke test: loads the built extension into Chromium, signs in to x.com with your Chrome profile's
 * session cookies (auth_token and ct0 only, read through the macOS keychain, never printed),
 * and checks the extension's selectors and shortcuts against the real site. Read-only: it
 * presses shortcuts and switches tabs, nothing that posts or follows.
 *
 * Run after X ships a redesign or before a store release: `bun run smoke:live`.
 * Screenshots land in artifacts/smoke/.
 */
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getCookies } from "@steipete/sweet-cookie";
import { chromium, type Page } from "playwright-core";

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
  await page.keyboard.press("z");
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
