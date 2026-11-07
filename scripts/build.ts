import { cpSync, rmSync } from "node:fs";
import { join } from "node:path";
import * as z from "zod/mini";
import { buildManifest } from "../src/manifest";

const root = join(import.meta.dir, "..");
const dist = join(root, "dist");

const PackageJson = z.object({ version: z.string() });
const { version } = PackageJson.parse(await Bun.file(join(root, "package.json")).json());

rmSync(dist, { recursive: true, force: true });

const result = await Bun.build({
  entrypoints: [join(root, "src/content.ts"), join(root, "src/background.ts")],
  outdir: dist,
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

cpSync(join(root, "static"), dist, { recursive: true });
await Bun.write(
  join(dist, "manifest.json"),
  `${JSON.stringify(buildManifest(version), null, 2)}\n`,
);
