import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type BrowserContext, type Page, type Worker } from "playwright-core";
import * as z from "zod/mini";

const root = join(import.meta.dir, "..");
const distDir = join(root, "dist/twitter-zen-mode");

export interface LaunchOptions {
  /** The HTML file that answers every x.com request. */
  page?: string;
  viewport?: { width: number; height: number };
  deviceScaleFactor?: number;
}

export interface Harness {
  context: BrowserContext;
  worker: Worker;
  open(path: string): Promise<Page>;
  close(): Promise<void>;
}

/**
 * Real Chromium with the built extension loaded, and every x.com request answered by the given
 * page, the test fixture by default: the extension runs exactly as in production against a mocked
 * X. Extensions need the full Chromium build (channel "chromium"), not headless shell.
 */
export async function launch({
  page: file = join(import.meta.dir, "fixtures/x.html"),
  viewport = { width: 1400, height: 900 },
  deviceScaleFactor = 1,
}: LaunchOptions = {}): Promise<Harness> {
  const userDataDir = mkdtempSync(join(tmpdir(), "twitter-zen-mode-chromium-"));
  const context = await chromium
    .launchPersistentContext(userDataDir, {
      channel: "chromium",
      headless: true,
      reducedMotion: "reduce",
      viewport,
      deviceScaleFactor,
      args: [`--disable-extensions-except=${distDir}`, `--load-extension=${distDir}`],
    })
    .catch((error: unknown) => {
      rmSync(userDataDir, { recursive: true, force: true });
      throw error;
    });
  const close = async () => {
    await context.close();
    rmSync(userDataDir, { recursive: true, force: true });
  };
  const html = await Bun.file(file).text();
  await context.route("https://x.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: html }),
  );
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker").catch(async (error: unknown) => {
      await close();
      throw error;
    }));

  return {
    context,
    worker,
    async open(path) {
      const page = await context.newPage();
      await page.goto(`https://x.com${path}`);
      await page.waitForSelector("#xzen-toggle");
      return page;
    },
    close,
  };
}

export function isZen(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.hasAttribute("data-xzen"));
}

export function waitForZen(page: Page, zen: boolean): Promise<unknown> {
  return page.waitForFunction(
    (expected) => document.documentElement.hasAttribute("data-xzen") === expected,
    zen,
  );
}

/** Whether a user can see the element: rendered, visible, and not faded out by any ancestor. */
export function isShown(page: Page, selector: string): Promise<boolean> {
  return page.evaluate((sel) => {
    const element = document.querySelector(sel);
    if (!element) throw new Error(`No element for ${sel}`);
    return element.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  }, selector);
}

const PageKeys = z.array(z.string());

/** Keys whose keydown reached X's page scripts, as recorded by the fixture. */
export async function pageKeys(page: Page): Promise<string[]> {
  return PageKeys.parse(await page.evaluate(() => Reflect.get(window, "pageKeys")));
}

export function selectedTab(page: Page): Promise<string | null> {
  return page.evaluate(
    () =>
      document.querySelector('#tablist [role="tab"][aria-selected="true"]')?.textContent ?? null,
  );
}
