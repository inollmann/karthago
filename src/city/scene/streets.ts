/*
 * Street plan and houses. Rows of houses run along the contour lines of the
 * Byrsa, as in the painted reconstructions: single rows on terraces up the
 * slope, double rows (back to back) in the plain. Alleys cross them radially.
 */
import { BYRSA, HILL_FOOT, contourPoint, heightAt, isBuildable } from "@/city/scene/terrain";
import { rng } from "@/city/scene/textures";

export type House = {
  at: [number, number];
  /** Ground level at the lowest corner and at the door side */
  ground: number;
  /** Rotation that turns the front (+z) to the street */
  rotY: number;
  w: number;
  d: number;
  h: number;
  /** Random value in 0..1 for variations */
  v: number;
};

type Ring = { rho: number; rows: 1 | 2; depth: number };

const STREET = 1.7;

/** Contour lines that carry house rows; the streets lie between them. */
const rings: Ring[] = [];
for (let rho = BYRSA.plateau + 3; rho < 120; ) {
  const rows = rho < HILL_FOOT - 4 ? 1 : 2;
  const depth = 2.8;
  rings.push({ rho: rho + (rows * depth) / 2, rows, depth });
  rho += rows * depth + STREET;
}

/** Contour line of the street below each ring */
export const ringStreets = rings.map((r) => r.rho + (r.rows * r.depth) / 2 + STREET / 2);

/** Alleys down the slope. One of them is the axis of the temple stair (south). */
const alleyCount = (rho: number) => (rho < 33 ? 9 : rho < 60 ? 18 : 36);
export const alleys = Array.from({ length: 36 }, (_, i) => ({
  angle: Math.PI / 2 + (i / 36) * Math.PI * 2,
  from: i % 4 === 0 ? BYRSA.plateau + 2 : i % 2 === 0 ? 33 : 60,
}));

/** Direction along the contour line at (rho, a), pointing to growing angles. */
function tangent(rho: number, a: number) {
  const [x0, z0] = contourPoint(rho, a - 0.01);
  const [x1, z1] = contourPoint(rho, a + 0.01);
  const l = Math.hypot(x1 - x0, z1 - z0);
  return [(x1 - x0) / l, (z1 - z0) / l, l / 0.02] as const;
}

function plan() {
  const r = rng(7);
  const houses: House[] = [];
  const gardens: [number, number][] = [];
  for (const ring of rings) {
    for (let row = 0; row < ring.rows; row++) {
      const rho = ring.rho + (row - (ring.rows - 1) / 2) * ring.depth;
      // Rows on a slope face downhill; in the plain each row faces its street
      const outward = ring.rows === 1 || row === 1 ? 1 : -1;
      const step = (Math.PI * 2) / alleyCount(rho);
      let a = r() * 0.1;
      let untilGap = 3;
      while (a < Math.PI * 2) {
        const w = 2.5 + r() * 1.5;
        const speed = tangent(rho, a)[2];
        const mid = a + w / 2 / speed;
        a += (w + 0.06) / speed;
        if (--untilGap <= 0) {
          a += 0.8 / speed;
          untilGap = 2 + Math.floor(r() * 4);
        }
        const off = (mid - Math.PI / 2) / step;
        if (Math.abs(off - Math.round(off)) * step * speed < w / 2 + 0.5) continue; // alley
        const [x, z] = contourPoint(rho, mid);
        if (!isBuildable(x, z)) continue;
        const v = r();
        if (v < 0.05) {
          gardens.push([x, z]);
          continue;
        }
        const [tx, tz] = tangent(rho, mid);
        const rotY = Math.atan2(tz * outward, -tx * outward);
        const d = ring.depth - r() * 0.35;
        const c = Math.cos(rotY);
        const s = Math.sin(rotY);
        const corners = [-1, 1].flatMap((i) => [-1, 1].map((j) => heightAt(x + (c * i * w + s * j * d) / 2, z + (-s * i * w + c * j * d) / 2)));
        const ground = Math.min(...corners);
        houses.push({ at: [x, z], ground, rotY, w, d, h: 1.5 + r() * 1.2 + (Math.max(...corners) - ground), v: r() });
      }
    }
  }
  return { houses, gardens };
}

let cache: ReturnType<typeof plan> | null = null;
export const streetPlan = () => (cache ??= plan());
