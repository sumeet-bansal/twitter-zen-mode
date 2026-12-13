import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { icons } from "../src/manifest";

/** The tile keeps the black tree visible on dark toolbars, and itself visible on white ones. */
const TILE = "#d9ecd2";

const TREE = await Bun.file(join(import.meta.dir, "../assets/tree-icon.svg")).text();
const TREE_HEIGHT = 184;
const TREE_STROKE = 9;

/** The store wants a square icon drawn 96x96 inside 128x128; toolbars show the others edge to edge. */
const STORE_SIZE = 128;
const STORE_PADDING = 16;

/** assets/tree-icon.svg, unchanged, on a rounded tile. */
export function iconSvg(size: number): string {
  const isStore = size === STORE_SIZE;
  const padding = isStore ? STORE_PADDING : 0;
  const tile = size - 2 * padding;
  const tree = tile * (isStore ? 0.78 : 0.9);
  // The trunk is centered. Where it is an odd number of pixels wide, half a pixel keeps it sharp.
  const isOdd = Math.round((tree * TREE_STROKE) / TREE_HEIGHT) % 2 === 1;
  const y = (size - tree) / 2;
  const x = y - (isOdd ? 0.5 : 0);
  const placed = TREE.replace(
    /<svg width="\d+" height="\d+"/,
    `<svg x="${x}" y="${y}" width="${tree}" height="${tree}"`,
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <rect x="${padding}" y="${padding}" width="${tile}" height="${tile}" rx="${tile * 0.22}" fill="${TILE}" />
    ${placed}
  </svg>`;
}

/** Every icon the manifest names, as PNG: Chrome does not accept SVG icons. */
export function renderIcons(): Record<string, Uint8Array> {
  return Object.fromEntries(
    Object.entries(icons).map(([size, path]) => [
      path,
      new Uint8Array(new Resvg(iconSvg(Number(size))).render().asPng()),
    ]),
  );
}
