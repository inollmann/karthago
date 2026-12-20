/*
 * Packs Karthago as a local Home Assistant app, without any registry.
 *
 *   npm run pack:homeassistant   writes build/homeassistant/karthago/
 *
 * Copy that folder into the folder for local apps of Home Assistant. It
 * contains the finished build, the server and a Dockerfile that only copies them.
 * Nothing from home/ is included.
 */
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const out = `${root}build/homeassistant/karthago`;
const read = (path) => readFileSync(`${root}${path}`, "utf8");
const { version } = JSON.parse(read("package.json"));

function replace(text, pattern, by) {
  if (!pattern.test(text)) throw new Error(`Not found: ${pattern}`);
  return text.replace(pattern, by);
}

const config = read("homeassistant/config.yaml");
if (!config.includes(`\nversion: "${version}"\n`)) throw new Error(`homeassistant/config.yaml must have version "${version}", like package.json`);

// The app is already built, so the first stage is dropped
let dockerfile = replace(read("Dockerfile"), /^FROM --platform[\s\S]*?(?=^FROM \S+ AS runtime$)/m, "");
dockerfile = replace(dockerfile, /--from=build \/app\/dist/, "dist");
dockerfile = replace(dockerfile, /--from=build (--chown=\S+) \/app\/data/, "$1 data");
// Supervisor builds for its own platform only and sets the labels itself
dockerfile = replace(dockerfile, /\n# Home Assistant has its own names[\s\S]*$/, "");
dockerfile = replace(dockerfile, /ARG VERSION=dev/, `ARG VERSION=${version}`);

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(`${root}homeassistant`, out, { recursive: true });
mkdirSync(`${out}/server`);
for (const file of readdirSync(`${root}server`)) if (/\.(mjs|css)$/.test(file)) cpSync(`${root}server/${file}`, `${out}/server/${file}`);
mkdirSync(`${out}/data`);
cpSync(`${root}dist`, `${out}/dist`, { recursive: true });
writeFileSync(`${out}/config.yaml`, replace(config, /^image:.*\n/m, ""));
writeFileSync(`${out}/Dockerfile`, dockerfile);
console.log(`Local app ${version} written to build/homeassistant/karthago`);
