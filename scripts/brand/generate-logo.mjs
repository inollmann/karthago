/*
 * Generates the Karthago logo SVGs in public/brand/:
 *   karthago-icon.svg, karthago-icon-small.svg, karthago-logo-horizontal.svg,
 *   karthago-logo-stacked.svg, karthago-wordmark.svg
 *
 * The icon geometry is defined below. The wordmark is converted to outlines
 * from Cinzel Bold (SIL Open Font License 1.1); no font is shipped.
 *
 * Usage (opentype.js is not a project dependency, install it ad hoc):
 *   npm install --no-save opentype.js@1.3.4
 *   node scripts/brand/generate-logo.mjs public/brand path/to/Cinzel-Bold.ttf
 * Cinzel: https://github.com/NDISCOVER/Cinzel (fonts/ttf/Cinzel-Bold.ttf)
 */
import opentype from "opentype.js";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const OUT = process.argv[2];
const FONT = process.argv[3];
mkdirSync(OUT, { recursive: true });

const C = { x: 470, y: 448 };
const f = (n) => +n.toFixed(1);
const pt = (r, deg, c = C) => [f(c.x + r * Math.cos((deg * Math.PI) / 180)), f(c.y + r * Math.sin((deg * Math.PI) / 180))];

/** Annular sector from angle a0 to a1 (clockwise, degrees). */
function sector(r1, r2, a0, a1) {
  const large = a1 - a0 > 180 ? 1 : 0;
  const [x1, y1] = pt(r2, a0), [x2, y2] = pt(r2, a1), [x3, y3] = pt(r1, a1), [x4, y4] = pt(r1, a0);
  return `M${x1} ${y1}A${r2} ${r2} 0 ${large} 1 ${x2} ${y2}L${x3} ${y3}A${r1} ${r1} 0 ${large} 0 ${x4} ${y4}Z`;
}
const rect = (x, y, w, h) => `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}Z`;
const circle = (cx, cy, r) => `M${f(cx - r)} ${f(cy)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
/** Rectangle of size w×h centred on (r, deg), rotated to face the centre. */
function radialRect(r, deg, w, h) {
  const [cx, cy] = pt(r, deg);
  const a = (deg * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux;
  const p = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([s, t]) => [f(cx + ux * s + vx * t), f(cy + uy * s + vy * t)]);
  return `M${p.map((q) => q.join(" ")).join("L")}Z`;
}
/** Pointed hull (vesica) of length l and beam b along the radius at (r, deg). */
function hull(r, deg, l, b) {
  const [cx, cy] = pt(r, deg);
  const a = (deg * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux;
  const P = (s, t) => `${f(cx + ux * s + vx * t)} ${f(cy + uy * s + vy * t)}`;
  // stern (outer, flat-ish) at +l/2, bow (pointed) at -l/2 towards the centre
  return `M${P(l / 2, -b * 0.38)}C${P(l * 0.1, -b * 0.62)} ${P(-l * 0.3, -b * 0.5)} ${P(-l / 2, 0)}C${P(-l * 0.3, b * 0.5)} ${P(l * 0.1, b * 0.62)} ${P(l / 2, b * 0.38)}Z`;
}

// --- geometry -------------------------------------------------------------
const STEM = { x0: 488, x1: 548 };
const K_ARM = "M548 330L735 178H812L548 390Z";
const K_LEG = "M548 466H612L832 720H735L548 508Z";
const K_STEM = rect(STEM.x0, C.y - 334, STEM.x1 - STEM.x0, 668);
const CAUSEWAY = rect(C.x + 30, C.y - 16, 735 - (C.x + 30), 32);
const CAUSEWAY_SMALL = rect(C.x + 30, C.y - 26, 768 - (C.x + 30), 52);
const ISLAND_RING = sector(72, 88, 0, 180) + sector(72, 88, 180, 360);
const ISLAND_DISC = circle(C.x, C.y, 88);
const GATE = rect(728, C.y - 40, 42, 80) + rect(718, C.y - 28, 12, 56);
const MOLES = `M768 ${C.y - 26}C818 ${C.y - 26} 856 ${C.y - 44} 868 ${C.y - 92}M768 ${C.y + 26}C818 ${C.y + 26} 856 ${C.y + 44} 868 ${C.y + 92}`;

function iconParts({ small = false } = {}) {
  const ink = [];
  const knock = { ring: [], band: [], stem: [], arms: [], hulls: [], causeway: [], island: [], moleEnds: [] };

  // Outer harbour wall: thin on the left, heavy on the right, open at the entrance (east)
  const outerLeft = sector(small ? 300 : 326, 338, 88, 272);
  const outerRight = sector(small ? 300 : 306, 338, 285, 351) + sector(small ? 300 : 306, 338, 9, 75);
  ink.push(["ring", outerLeft + outerRight]);

  if (!small) {
    // Ship-shed ring on the west side, in five blocks; windows on three of them
    const blocks = [[96, 126], [129, 158], [161, 199], [202, 231], [234, 264]];
    ink.push(["band", blocks.map(([a, b]) => sector(252, 300, a, b)).join("")]);
    for (const a of [111, 180, 249]) for (const d of [-7, 0, 7]) knock.band.push(radialRect(276, a + d, 13, 13));
    // Towers on the outer wall: west, and where the K stem crosses it
    ink.push(["solid", radialRect(332, 180, 40, 46)]);
    knock.ring.push(radialRect(332, 180, 14, 20));
    // Inner quay with end posts
    ink.push(["solid", sector(214, 228, 100, 260) + radialRect(221, 100.5, 34, 10) + radialRect(221, 259.5, 34, 10)]);
    // Docked ships on their slipways
    for (const a of [138, 152, 166, 180, 194, 208, 222]) {
      ink.push(["hull", hull(166, a, 58, 21)]);
      ink.push(["solid", radialRect(206, a, 18, 4)]);
    }
  }

  // Towers at both ends of the K stem
  for (const y of small ? [] : [C.y - 334, C.y + 334]) {
    ink.push(["solid", rect(494, y - 26, 48, 52)]);
    knock.stem.push(rect(512, y - 13, 12, 26));
  }
  ink.push(["stem", K_STEM]);
  ink.push(["arms", K_ARM + K_LEG]);
  // Island: ring wall and the admiralty building
  if (small) ink.push(["island", circle(C.x, C.y, 88)]);
  else ink.push(["island", ISLAND_RING]);
  if (!small) ink.push(["solid", rect(C.x - 32, C.y - 34, 62, 70) + `M${C.x - 30} ${C.y - 40}L${C.x - 1} ${C.y - 60}L${C.x + 28} ${C.y - 40}Z` + rect(C.x - 54, C.y - 26, 14, 52)]);
  // Causeway with battlements to the gate at the harbour mouth
  ink.push(["causeway", small ? CAUSEWAY_SMALL : CAUSEWAY]);
  if (!small) for (let x = 590; x < 720; x += 26) knock.causeway.push(rect(x, C.y - 17, 12, 8));
  if (!small) ink.push(["solid", GATE]);
  // Breakwaters (moles) with round heads
  ink.push(["moles", MOLES]);
  for (const s of [-1, 1]) {
    ink.push(["solid", circle(870, C.y + s * 100, small ? 24 : 15)]);
    if (!small) knock.moleEnds.push(circle(870, C.y + s * 100, 5));
  }
  return { ink, knock };
}

function iconSvgBody(id, opts) {
  const { ink, knock } = iconParts(opts);
  const gap = (d, w) => `<path d="${d}" fill="#000" stroke="#000" stroke-width="${w}" stroke-linejoin="round"/>`;
  const mask = (name, inner) =>
    `<mask id="${id}-${name}" maskUnits="userSpaceOnUse" x="0" y="0" width="1000" height="1000"><rect width="1000" height="1000" fill="#fff"/>${inner}</mask>`;
  const kAll = K_STEM + K_ARM + K_LEG;
  const masks = [
    // the ring and moles pass behind the K
    mask("ring", gap(kAll, 26) + knock.ring.map((d) => gap(d, 0)).join("")),
    mask("band", knock.band.map((d) => gap(d, 0)).join("")),
    // the stem passes behind the island; tower slots
    mask("stem", gap(ISLAND_DISC, 24) + knock.stem.map((d) => gap(d, 0)).join("")),
    // the arms pass behind the island and the causeway
    mask("arms", gap(ISLAND_DISC, 24) + gap(CAUSEWAY, 22)),
    mask("hulls", knock.hulls.map((d) => gap(d, 0)).join("")),
    mask("causeway", knock.causeway.map((d) => gap(d, 0)).join("")),
    mask("solid", knock.stem.map((d) => gap(d, 0)).join("") + knock.moleEnds.map((d) => gap(d, 0)).join("")),
  ];
  const draw = ink
    .map(([kind, d]) => {
      if (kind === "moles") return `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${opts.small ? 30 : 16}" mask="url(#${id}-ring)"/>`;
      const m = { ring: "ring", band: "band", stem: "stem", arms: "arms", hull: "hulls", causeway: "causeway", solid: "solid" }[kind];
      return `<path d="${d}"${m ? ` mask="url(#${id}-${m})"` : ""}/>`;
    })
    .join("\n    ");
  return `<defs>${masks.join("")}</defs>\n  <g class="ink">\n    ${draw}\n  </g>`;
}

// --- wordmark ------------------------------------------------------------------
const fontBuf = readFileSync(FONT);
const font = opentype.parse(fontBuf.buffer.slice(fontBuf.byteOffset, fontBuf.byteOffset + fontBuf.byteLength));

/** "KARTHAGO" with a crossbar-less A (the V glyph turned by 180°). */
function wordmark({ left, baseline, cap, width, tracking }) {
  const size = (cap / font.tables.os2.sCapHeight) * font.unitsPerEm;
  const letters = [..."KARTHAGO"].map((ch) => {
    const glyph = font.charToGlyph(ch === "A" ? "V" : ch);
    const path = glyph.getPath(0, 0, size);
    const bb = path.getBoundingBox();
    return { ch, path, bb, w: bb.x2 - bb.x1 };
  });
  const ink = letters.reduce((s, l) => s + l.w, 0);
  const gapW = width ? (width - ink) / (letters.length - 1) : tracking * cap;
  let x = left;
  const out = [];
  for (const l of letters) {
    const dx = x - l.bb.x1;
    const rotate = l.ch === "A";
    const cxr = (l.bb.x1 + l.bb.x2) / 2, top = l.bb.y1, bot = l.bb.y2;
    const tf = (px, py) => {
      let X = px, Y = py;
      if (rotate) { X = 2 * cxr - px; Y = top + bot - py; }
      return [f(X + dx), f(Y + baseline)];
    };
    let d = "";
    for (const c of l.path.commands) {
      if (c.type === "Z") { d += "Z"; continue; }
      const pts = [];
      if (c.x1 !== undefined) pts.push(tf(c.x1, c.y1));
      if (c.x2 !== undefined) pts.push(tf(c.x2, c.y2));
      pts.push(tf(c.x, c.y));
      d += c.type + pts.map((p) => p.join(" ")).join(" ");
    }
    out.push(d);
    x += l.w + gapW;
  }
  return { d: out.join(""), right: x - gapW };
}

// --- files ------------------------------------------------------------------------
const STYLE = `<style>.ink{color:#000;fill:currentColor}@media (prefers-color-scheme:dark){.ink{color:#fff}}</style>`;
const head = (vb, label = "Karthago") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="${label}">\n  <title>${label}</title>\n  ${STYLE}`;
const fontNote = `<!-- Wordmark: Cinzel Bold outlines (SIL Open Font License 1.1); the A is the V glyph turned 180° -->`;

// Icon only (square)
writeFileSync(`${OUT}/karthago-icon.svg`, `${head("95 63 800 800")}\n  ${iconSvgBody("i", {})}\n</svg>\n`);
writeFileSync(`${OUT}/karthago-icon-small.svg`, `${head("95 63 800 800")}\n  <!-- Reduced detail for sizes below ~48 px (favicon, sidebar) -->\n  ${iconSvgBody("s", { small: true })}\n</svg>\n`);

// Stacked: icon above, name and ornament below
{
  const probe = wordmark({ left: 0, baseline: 0, cap: 72, tracking: 0.28 });
  const wm = wordmark({ left: 470 - probe.right / 2, baseline: 960, cap: 72, tracking: 0.28 });
  const x0 = Math.min(95, Math.floor(470 - probe.right / 2 - 20));
  const x1 = Math.max(895, Math.ceil(470 + probe.right / 2 + 20));
  const orn = `<g class="ink" fill="none" stroke="currentColor" stroke-width="5"><path d="M210 1020H452M488 1020H730"/><circle cx="470" cy="1020" r="13"/></g><circle class="ink" cx="470" cy="1020" r="5"/>`;
  writeFileSync(
    `${OUT}/karthago-logo-stacked.svg`,
    `${head(`${x0} 63 ${x1 - x0} 985`)}\n  ${iconSvgBody("v", {})}\n  ${fontNote}\n  <path class="ink" d="${wm.d}"/>\n  ${orn}\n</svg>\n`,
  );
}
// Horizontal: icon left, name right
{
  const wm = wordmark({ left: 960, baseline: 448 + 70, cap: 140, tracking: 0.32 });
  const w = Math.ceil(wm.right + 40);
  writeFileSync(
    `${OUT}/karthago-logo-horizontal.svg`,
    `${head(`95 63 ${w - 95} 800`)}\n  ${iconSvgBody("h", {})}\n  ${fontNote}\n  <path class="ink" d="${wm.d}"/>\n</svg>\n`,
  );
}
// Wordmark only (for the sidebar next to the icon)
{
  const wm = wordmark({ left: 0, baseline: 100, cap: 100, tracking: 0.32 });
  writeFileSync(`${OUT}/karthago-wordmark.svg`, `${head(`-4 -4 ${Math.ceil(wm.right + 8)} 108`)}\n  ${fontNote}\n  <path class="ink" d="${wm.d}"/>\n</svg>\n`);
}
console.log("written");
