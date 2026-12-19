/*
 * Optimises an own 3D model. Usage and background: docs/flat.md.
 *
 *   node scripts/flat/run.mjs <export.glb> [draco.glb]
 *
 * Writes home/model.glb for Karthago (Meshopt) and, if asked for, a Draco
 * version for other viewers. Run `npm install --prefix scripts/flat` first.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [input, draco] = process.argv.slice(2).map((p) => resolve(p));
const target = fileURLToPath(new URL("../../home/model.glb", import.meta.url));
if (!input) throw new Error("usage: run.mjs <export.glb> [draco.glb]");
if (input === draco || input === target) throw new Error("the export must not be overwritten");
const cwd = fileURLToPath(new URL(".", import.meta.url));
mkdirSync(new URL(".work/", import.meta.url), { recursive: true });
copyFileSync(input, new URL(".work/in.glb", import.meta.url));
for (const args of [["visibility.mjs", ".work/in.glb"], ["optimize.mjs", ".work/in.glb", target, ...(draco ? [draco] : [])]]) {
  const { status } = spawnSync(process.execPath, args, { cwd, stdio: "inherit" });
  if (status) process.exit(status);
}
