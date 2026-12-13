/**
 * Renders the Chrome Web Store images into artifacts/store/: three screenshots of the built
 * extension on store/timeline.html, the promo tile, and a sheet of every icon size for review.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { icons } from "../src/manifest";
import { launch, waitForZen } from "../test/harness";
import { iconSvg, renderIcons } from "./icons";

const root = join(import.meta.dir, "..");
const output = join(root, "artifacts/store");
mkdirSync(output, { recursive: true });

/** A laptop-sized window, scaled down to the 1280x800 the store takes. */
const WINDOW = { width: 1440, height: 900 };
const SCALE = 1280 / WINDOW.width;

async function screenshots(): Promise<void> {
  const harness = await launch({
    page: join(root, "store/timeline.html"),
    viewport: WINDOW,
    deviceScaleFactor: SCALE,
  });
  const page = await harness.open("/home");
  await page.screenshot({ path: join(output, "1-zen-on.png") });
  await page.keyboard.press("z");
  await waitForZen(page, false);
  await page.screenshot({ path: join(output, "2-zen-off.png") });
  await page.keyboard.press("z");
  await waitForZen(page, true);
  await page.keyboard.press("/");
  await page.keyboard.type("footbridge");
  await page.screenshot({ path: join(output, "3-search.png") });
  await harness.close();
}

function iconSheet(): string {
  const rendered = renderIcons();
  const images = Object.entries(icons).map(([size, path]) => {
    const source = `data:image/png;base64,${Buffer.from(rendered[path] ?? []).toString("base64")}`;
    const actual = `<img src="${source}" width="${size}">`;
    const enlarged = `<img src="${source}" width="192" style="image-rendering: pixelated">`;
    return `<figure>${actual}${enlarged}<figcaption>${size}</figcaption></figure>`;
  });
  const row = (background: string) =>
    `<div style="background: ${background}">${images.join("")}</div>`;
  return `<style>
      body { margin: 0; font: 14px system-ui; color: #80868b }
      div, figure { display: flex; align-items: center; gap: 16px }
      div { gap: 40px; padding: 24px }
      figure { margin: 0 }
    </style>${row("#ffffff")}${row("#dee1e6")}${row("#35363a")}${row("#202124")}`;
}

async function drawings(): Promise<void> {
  const harness = await launch({ viewport: { width: 440, height: 280 }, deviceScaleFactor: 1 });
  const page = await harness.context.newPage();
  await page.setContent(await Bun.file(join(root, "store/promo-tile.html")).text());
  await page.evaluate((icon) => {
    document.body.innerHTML = `${icon}<div>Zen Mode<small>for Twitter</small></div>`;
  }, iconSvg(132));
  await page.screenshot({ path: join(output, "promo-tile.png") });
  await page.setViewportSize({ width: 1360, height: 960 });
  await page.setContent(iconSheet());
  await page.screenshot({ path: join(output, "icon-sheet.png") });
  await harness.close();
}

await screenshots();
await drawings();
console.log(output);
