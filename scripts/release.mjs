/*
 * Prepares a release: finds out whether one is due, writes the version into
 * all files and adds the changes to the changelog that Home Assistant shows.
 * Prints the new version, or nothing when no release is due. The workflow
 * .github/workflows/release.yml builds, commits and publishes it.
 *
 *   node scripts/release.mjs                    when the app changed since the last tag
 *   node scripts/release.mjs patch|minor|major  in any case
 *
 * A version that was raised by hand in package.json and has no tag yet is
 * released as it is.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const lines = (text) => text.split("\n").filter(Boolean);

// What ends up in the image or in the Home Assistant app. Documentation, tests and tools do not.
const APP = [
  "src", "server", "public", "examples", "homeassistant", "index.html", "Dockerfile", "LICENSE.md",
  "package.json", "package-lock.json", ":(glob)vite*.ts", ":(glob)tsconfig*.json",
  ":(exclude,glob)**/*.test.ts", ":(exclude)server/test",
];

const bump = process.argv[2] || "auto";
if (!["auto", "patch", "minor", "major"].includes(bump)) throw new Error(`Unknown step: ${bump}`);

const current = JSON.parse(readFileSync(`${root}package.json`, "utf8")).version;
if (!/^\d+\.\d+\.\d+$/.test(current)) throw new Error(`Not a version: ${current}`);
const last = git("describe", "--tags", "--match", "v*", "--abbrev=0");
const raised = !git("tag", "--list", `v${current}`);

if (raised || bump !== "auto" || git("diff", "--name-only", `${last}..HEAD`, "--", ...APP)) {
  const [major, minor, patch] = current.split(".").map(Number);
  const next = raised
    ? current
    : { auto: `${major}.${minor}.${patch + 1}`, patch: `${major}.${minor}.${patch + 1}`, minor: `${major}.${minor + 1}.0`, major: `${major + 1}.0.0` }[bump];

  const replace = (file, pattern) => {
    const text = readFileSync(root + file, "utf8");
    if (!pattern.test(text)) throw new Error(`No version found in ${file}`);
    writeFileSync(root + file, text.replace(pattern, (_, before, after) => before + next + after));
  };
  replace("package.json", /^(  "version": ")[^"]*(")/m);
  // The lock file names it twice: at the top and in the entry of the root package
  replace("package-lock.json", /^(  "version": ")[^"]*(")/m);
  replace("package-lock.json", /^(      "version": ")[^"]*(")/m);
  replace("homeassistant/config.yaml", /^(version: ")[^"]*(")/m);

  const changes = lines(git("log", "--no-merges", "--format=- %s", `${last}..HEAD`));
  const file = `${root}homeassistant/CHANGELOG.md`;
  const title = "# Changelog\n";
  const older = existsSync(file) ? readFileSync(file, "utf8").replace(title, "") : "";
  writeFileSync(file, `${title}\n## ${next}\n\n${changes.join("\n") || "- Rebuilt without changes"}\n${older}`);
  console.log(next);
}
