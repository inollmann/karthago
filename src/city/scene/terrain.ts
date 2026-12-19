/*
 * Terrain model of the Carthage peninsula after common reconstructions
 * (the well-known aerial painting of Punic Carthage and the site plan):
 *
 * - the coast runs roughly north–south along the east side of the city;
 * - the broad Byrsa hill rises north-west of the harbours, its slopes
 *   covered by terraced houses, the temple precinct on its flat top;
 * - the circular naval harbour (Kothon) lies just behind the sea wall,
 *   south-south-east of the Byrsa; the elongated commercial harbour lies
 *   south of it and opens to the sea at its southern end;
 * - the agora lies between the Kothon, the Byrsa and the sea;
 * - the garden suburb of Megara lies north of the city.
 *
 * Units: 1 scene unit ≈ 10 m. Axes: +x east, +z south, +y up. Sea level y = 0.
 * Distances are compressed compared to the real city.
 */

import { buildingById, buildings, type BuildingId } from "@/city/buildings";

export const SEA_LEVEL = 0;
export const BASIN_DEPTH = -1.6;

export const BYRSA = { x: -12, z: -33, top: 14, plateau: 10 };
export const KOTHON = { x: 7, z: 25, r: 9.5, island: 3.6 };
export const TRADE_HARBOUR = { x0: -1, x1: 9, z0: 36, z1: 60 };
export const CHANNEL_INNER = { x0: 3, x1: 7, z0: 33, z1: 37 };
export const CHANNEL_OUTER = { x0: 1.5, x1: 5.5, z0: 59, z1: 75 };

/** Land wall (west) and north wall positions; the sea walls follow the coast. */
export const WALL = { west: -64, north: -62, coastOffset: 3.5 };

/** Gates: z positions in the land wall, x position in the north wall */
export const GATES = { west: [-8, 36], north: 22 };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Piecewise-linear interpolation through sorted [key, value] pairs. */
function lerpTable(table: [number, number][], k: number) {
  if (k <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [k1, v1] = table[i];
    if (k <= k1) {
      const [k0, v0] = table[i - 1];
      return v0 + ((v1 - v0) * (k - k0)) / (k1 - k0);
    }
  }
  return table[table.length - 1][1];
}

// East coast: x of the shoreline for a given z (north → south)
const EAST_COAST: [number, number][] = [
  [-220, 78], [-110, 68], [-70, 61], [-40, 53], [-15, 43], [5, 35], [25, 29.5], [45, 28], [80, 27],
];
// South coast: z of the shoreline for a given x (west → east)
const SOUTH_COAST: [number, number][] = [
  [-220, 92], [-70, 76], [-20, 70], [40, 69],
];

export const eastCoastX = (z: number) => lerpTable(EAST_COAST, z) + 1.5 * Math.sin(z * 0.11);
export const southCoastZ = (x: number) => lerpTable(SOUTH_COAST, x) + 1.2 * Math.sin(x * 0.09);

/**
 * The outer wall around Megara. The garden suburb lay inside the
 * fortifications (Appian, Pun. 117): the land wall runs on to the north and
 * turns to the coast. North-west corner of the city → east coast.
 */
export const MEGARA_WALL: [number, number][] = [
  [WALL.west, WALL.north], [-68, -86], [-66, -108], [-54, -127], [-32, -138], [0, -142], [36, -140], [eastCoastX(-136) - WALL.coastOffset, -136],
];

const inRect = (x: number, z: number, r: { x0: number; x1: number; z0: number; z1: number }, m = 0) =>
  x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;

/** How far inland a point is, roughly in units (negative = sea). */
export function landness(x: number, z: number) {
  return Math.min(eastCoastX(z) - x, southCoastZ(x) - z);
}

export function inBasin(x: number, z: number, margin = 0) {
  const d = Math.hypot(x - KOTHON.x, z - KOTHON.z);
  if (d < KOTHON.r + margin && d > KOTHON.island - margin) return true;
  return (
    inRect(x, z, TRADE_HARBOUR, margin) ||
    inRect(x, z, CHANNEL_INNER, margin) ||
    inRect(x, z, CHANNEL_OUTER, margin)
  );
}

/* Byrsa --------------------------------------------------------------------
 * The hill is not a perfect cone: its outline bulges with the angle. Streets
 * and house rows use the same outline, so they follow the contour lines. */

const outline = (a: number) => 1 + 0.09 * Math.cos(2 * (a - 0.6)) + 0.05 * Math.sin(3 * a + 1) + 0.02 * Math.sin(5 * a);

/** Distance from the hilltop, measured so that a contour line has one value. */
export function hillDistance(x: number, z: number) {
  const dx = x - BYRSA.x;
  const dz = z - BYRSA.z;
  return Math.hypot(dx, dz) / outline(Math.atan2(dz, dx));
}

/** Point on the contour line `rho` at angle `a` (0 = east, π/2 = south). */
export function contourPoint(rho: number, a: number): [number, number] {
  const r = rho * outline(a);
  return [BYRSA.x + Math.cos(a) * r, BYRSA.z + Math.sin(a) * r];
}

/** Where the hill runs out into the plain */
export const HILL_FOOT = 38;

/** Smooth pseudo-random field in -1..1 for gentle relief. */
export const relief = (x: number, z: number) =>
  (Math.sin(x * 0.031 + 1.3 * Math.sin(z * 0.021)) + Math.sin(z * 0.037 + 1.7 * Math.sin(x * 0.017 + 2)) + Math.sin((x + z) * 0.052 + 4)) / 3;

function naturalHeight(x: number, z: number) {
  const fromCity = Math.hypot(x + 12, z + 5);
  return (
    0.75 +
    BYRSA.top * (1 - smoothstep(BYRSA.plateau, HILL_FOOT, hillDistance(x, z))) +
    0.2 * relief(x * 2, z * 2) +
    // rolling farmland outside the walls, then the ridges that frame the scene
    2.2 * smoothstep(72, 110, fromCity) * (1 + relief(x, z)) +
    24 * smoothstep(150, 300, fromCity) * (0.62 + 0.38 * relief(x * 0.8 + 40, z * 0.8))
  );
}

/* Building plots -----------------------------------------------------------
 * Landmarks stand on levelled ground. From the edge of a plot the terrain may
 * rise or fall by at most BANK until it meets the natural slope, so no hill
 * ever reaches into a square. */

/** Steepest slope beside a plot: 1 = 45° */
const BANK = 1;

type Plot = { x: number; z: number; hw: number; hd: number; level: number };

const PLOT_SIZE: Partial<Record<BuildingId, [hw: number, hd: number]>> = {
  agora: [12.5, 10],
  markt: [7.6, 7],
  megara: [6, 8.5],
  hannibal: [6.2, 6.2],
  neubau: [7.5, 5],
};

export const plots: Plot[] = buildings.flatMap((b) => {
  const size = PLOT_SIZE[b.id];
  if (!size) return [];
  const [x, z] = b.at;
  // The market adjoins the agora, so both share one level
  const level = b.id === "markt" ? naturalHeight(...buildingById.agora.at) : naturalHeight(x, z);
  return [{ x, z, hw: size[0], hd: size[1], level }];
});

/** Distance to the edge of a plot, 0 inside. */
const plotDistance = (p: Plot, x: number, z: number) =>
  Math.hypot(Math.max(0, Math.abs(x - p.x) - p.hw), Math.max(0, Math.abs(z - p.z) - p.hd));

/** Terrain height at (x, z). */
export function heightAt(x: number, z: number) {
  let base = naturalHeight(x, z);
  for (const p of plots) {
    const reach = plotDistance(p, x, z) * BANK;
    base = clamp(base, p.level - reach, p.level + reach);
  }
  const land = smoothstep(-1, 3, landness(x, z));
  const h = -2.5 + (base + 2.5) * land;
  if (Math.hypot(x - KOTHON.x, z - KOTHON.z) < KOTHON.island + 0.4) return 0.9;
  return inBasin(x, z) ? BASIN_DEPTH : h;
}

/** Distance to the outer wall of Megara. */
export function megaraWallDistance(x: number, z: number) {
  let best = Infinity;
  for (let i = 1; i < MEGARA_WALL.length; i++) {
    const [ax, az] = MEGARA_WALL[i - 1];
    const dx = MEGARA_WALL[i][0] - ax;
    const dz = MEGARA_WALL[i][1] - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** True in the gardens between the north wall and the outer wall. */
export function inMegara(x: number, z: number) {
  if (z > WALL.north) return false;
  let inside = false;
  const ring: [number, number][] = [...MEGARA_WALL, [90, -136], [90, WALL.north]];
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** True inside the city walls. */
export function insideWalls(x: number, z: number) {
  return x > WALL.west + 2.5 && z > WALL.north + 2.5 && landness(x, z) > WALL.coastOffset + 2;
}

/** True where the land is free for ordinary houses. */
export function isBuildable(x: number, z: number) {
  if (!insideWalls(x, z)) return false;
  if (inBasin(x, z, 5.5)) return false;
  if (Math.hypot(x - KOTHON.x, z - KOTHON.z) < KOTHON.r + 5.8) return false; // ship shed ring
  if (hillDistance(x, z) < BYRSA.plateau + 1) return false; // temple precinct
  if (Math.abs(x - BYRSA.x) < 5 && z > BYRSA.z && z < BYRSA.z + HILL_FOOT) return false; // monumental stair
  if (plots.some((p) => plotDistance(p, x, z) < 1.6)) return false; // landmarks
  return true;
}
