/**
 * Builds the extension once and writes it twice, with identical files: dist/<slug>/ for Chrome's
 * Load unpacked, and dist/<slug>.xpi for Firefox-based browsers.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { unzipSync, zipSync } from "fflate";
import * as z from "zod/mini";
import { buildManifest } from "../src/manifest";
import { renderIcons } from "./icons";

type Files = Record<string, Uint8Array>;

/** A fixed timestamp, so the same sources always produce the same archive. */
const ARCHIVE_DATE = new Date(2026, 0, 1);

const root = join(import.meta.dir, "..");
const dist = join(root, "dist");

const PackageJson = z.object({ name: z.string(), version: z.string() });
const { name, version } = PackageJson.parse(await Bun.file(join(root, "package.json")).json());
const folder = join(dist, name);
const archive = join(dist, `${name}.xpi`);

function readFolder(path: string): Files {
  const files = readdirSync(path, { recursive: true, withFileTypes: true }).filter(
    (entry) => entry.isFile() && entry.name !== ".DS_Store",
  );
  return Object.fromEntries(
    files.map((entry) => {
      const file = join(entry.parentPath, entry.name);
      return [relative(path, file), new Uint8Array(readFileSync(file))];
    }),
  );
}

const result = await Bun.build({
  entrypoints: [join(root, "src/content.ts"), join(root, "src/background.ts")],
  naming: "[name].js",
  target: "browser",
  // Content scripts load as classic scripts, so each entry is a self-contained IIFE.
  format: "iife",
  minify: false,
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
const scripts = await Promise.all(
  result.outputs.map(
    async (output) => [basename(output.path), new Uint8Array(await output.arrayBuffer())] as const,
  ),
);

const files: Files = {
  "manifest.json": new TextEncoder().encode(
    `${JSON.stringify(buildManifest(name, version), null, 2)}\n`,
  ),
  ...Object.fromEntries(scripts),
  ...readFolder(join(root, "static")),
  ...renderIcons(),
};

rmSync(dist, { recursive: true, force: true });
for (const [path, contents] of Object.entries(files)) {
  mkdirSync(dirname(join(folder, path)), { recursive: true });
  writeFileSync(join(folder, path), contents);
}
writeFileSync(archive, zipSync(files, { mtime: ARCHIVE_DATE }));

if (!Bun.deepEquals(readFolder(folder), unzipSync(new Uint8Array(readFileSync(archive))))) {
  throw new Error(`${folder} and ${archive} hold different files`);
}
