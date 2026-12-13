/**
 * Builds and zips dist/ into the upload the Chrome Web Store takes:
 * artifacts/twitter-zen-mode-<version>.zip, with manifest.json at the zip root.
 */
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import * as z from "zod/mini";

const root = join(import.meta.dir, "..");
const PackageJson = z.object({ name: z.string(), version: z.string() });
const { name, version } = PackageJson.parse(await Bun.file(join(root, "package.json")).json());

const build = Bun.spawnSync(["bun", "run", "scripts/build.ts"], {
  cwd: root,
  stdio: ["inherit", "inherit", "inherit"],
});
if (build.exitCode !== 0) process.exit(build.exitCode);

const artifacts = join(root, "artifacts");
mkdirSync(artifacts, { recursive: true });
const zipPath = join(artifacts, `${name}-${version}.zip`);
rmSync(zipPath, { force: true });

// -X drops macOS extended attributes; -r from inside dist/ keeps manifest.json at the root.
const zip = Bun.spawnSync(["zip", "-X", "-r", zipPath, ".", "-x", ".DS_Store"], {
  cwd: join(root, "dist"),
  stdio: ["inherit", "ignore", "inherit"],
});
if (zip.exitCode !== 0) process.exit(zip.exitCode);
console.log(zipPath);
