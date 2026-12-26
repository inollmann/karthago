/*
 * Renders the icons of the installed app (public/brand/app-icon-*.png) from
 * the logo. Run it again after generate-logo.mjs has changed the logo:
 *
 *   node scripts/brand/generate-app-icons.mjs
 *
 * Needs the browser of Playwright (npx playwright install chromium).
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const OUT = fileURLToPath(new URL("../../public/brand/", import.meta.url));
const GROUND = "#030303"; // --ground of the dark theme
const svg = (name) => `data:image/svg+xml;base64,${readFileSync(`${OUT}${name}`).toString("base64")}`;

// logo: share of the width. Android cuts maskable icons down to a circle of
// 80 %, iOS rounds the corners itself, so both get a full square.
const ICONS = [
  { file: "app-icon-192.png", size: 192, logo: 0.76, radius: 0.22, source: "karthago-icon-small.svg" },
  { file: "app-icon-512.png", size: 512, logo: 0.76, radius: 0.22, source: "karthago-icon.svg" },
  { file: "app-icon-maskable-512.png", size: 512, logo: 0.6, radius: 0, source: "karthago-icon.svg" },
  { file: "app-icon-apple-180.png", size: 180, logo: 0.72, radius: 0, source: "karthago-icon-small.svg" },
];

const browser = await chromium.launch();
const page = await browser.newPage({ colorScheme: "dark" }); // the logo is white in dark mode
for (const { file, size, logo, radius, source } of ICONS) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>
    body { margin: 0; }
    div { width: ${size}px; height: ${size}px; display: grid; place-items: center; background: ${GROUND}; border-radius: ${size * radius}px; }
    img { width: ${size * logo}px; height: ${size * logo}px; }
  </style><div><img src="${svg(source)}"></div>`);
  await page.locator("img").evaluate((img) => img.decode());
  await page.screenshot({ path: OUT + file, omitBackground: true });
}
await browser.close();
console.log(`${ICONS.length} icons written`);
