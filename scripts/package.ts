/**
 * Builds the extension and copies its archive to the upload the Chrome Web Store takes:
 * artifacts/twitter-zen-mode-<version>.zip, with manifest.json at the zip root.
 */
import { cpSync } from "node:fs";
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

const upload = join(root, "artifacts", `${name}-${version}.zip`);
cpSync(join(root, "dist", `${name}.xpi`), upload);
console.log(upload);
