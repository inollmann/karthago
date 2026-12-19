/*
 * Keeps the own home out of the repository.
 *
 *   node scripts/check-private.mjs --staged   what the next commit contains (pre-commit hook)
 *   node scripts/check-private.mjs            every file that is tracked or could be added
 *
 * Fails on files in home/, on 3D models, and on text that contains an entity
 * id, a position or a room outline from home/home.json.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const git = (...args) => execFileSync("git", args, { cwd: root, maxBuffer: 1 << 28 });
const staged = process.argv.includes("--staged");
const list = (...args) => git(...args, "-z").toString().split("\0").filter(Boolean);
const files = staged ? list("diff", "--cached", "--name-only", "--diff-filter=d") : list("ls-files", "--cached", "--others", "--exclude-standard");

const ids = new Set();
const places = new Set();
const squash = (text) => text.replace(/\s+/g, "");
function collect(value) {
  if (typeof value === "string" && /^[a-z_]+\.[a-z0-9_]+$/.test(value)) ids.add(value);
  else if (Array.isArray(value) && value.length >= 3 && value.every((v) => typeof v === "number")) {
    // Round values such as 0,0,0 occur anywhere
    if (value.filter((v) => !Number.isInteger(v)).length >= 2) places.add(squash(JSON.stringify(value)).slice(1, -1));
  } else if (value && typeof value === "object")
    for (const [key, v] of Object.entries(value)) {
      collect(key);
      collect(v);
    }
}
const read = (path) => JSON.parse(readFileSync(new URL(path, new URL("..", import.meta.url)), "utf8"));
if (existsSync(new URL("../home/home.json", import.meta.url))) {
  const { model, $schema, ...own } = read("home/home.json");
  collect(own);
  // Whoever started from the example shares some of its values
  const mine = [new Set(ids), new Set(places)];
  ids.clear();
  places.clear();
  collect(read("examples/home/home.json"));
  for (const [all, set] of [[mine[0], ids], [mine[1], places]]) {
    const example = new Set(set);
    set.clear();
    for (const v of all) if (!example.has(v)) set.add(v);
  }
}

const problems = [];
for (const file of files) {
  if (file.startsWith("home/")) problems.push(`${file}: the folder home/ is private`);
  else if (/\.(glb|gltf|blend\d*)$/i.test(file)) problems.push(`${file}: 3D models stay out of the repository`);
  else {
    if (!staged && !existsSync(new URL(`../${encodeURI(file)}`, import.meta.url))) continue;
    const text = (staged ? git("show", `:${file}`) : readFileSync(`${root}/${file}`)).toString("utf8");
    const id = [...ids].find((v) => text.includes(v));
    if (id) problems.push(`${file}: contains the id ${id} from home/home.json`);
    const dense = squash(text);
    const place = [...places].find((v) => dense.includes(v));
    if (place) problems.push(`${file}: contains the position ${place} from home/home.json`);
  }
}
if (problems.length) {
  console.error(`Private data of your home would be published:\n\n  ${problems.join("\n  ")}\n`);
  process.exit(1);
}
console.log(`No private home data in ${files.length} files.`);
