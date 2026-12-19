/*
 * The land outside the walls. Ancient authors describe the surroundings of
 * Carthage as intensely farmed: gardens, olives, vines, grain and pasture,
 * with scattered farmsteads (Diodorus 20.8). The gardens of Megara inside the
 * outer wall were divided by low walls, hedges and ditches (Appian, Pun. 117).
 * This module only plans it: ground.ts paints it, environment.tsx plants it.
 */
import * as THREE from "three";
import { GATES, WALL, inMegara, landness, megaraWallDistance } from "@/city/scene/terrain";
import { rng } from "@/city/scene/textures";
import { buildingById } from "@/city/buildings";

type P = [number, number];
export type Crop = "wheat" | "stubble" | "fallow" | "barley" | "pasture" | "vines" | "olives" | "garden" | "farm";
export type Field = {
  crop: Crop;
  /** Corners, in order */
  poly: P[];
  center: P;
  /** Angle of the field's long side, as a rotation around y */
  rotY: number;
  length: number;
  width: number;
  /** Maps field coordinates (-0.5..0.5 along length and width) to the ground */
  at: (u: number, v: number) => P;
};

const shrine = buildingById.megara.at;

/** Roads leave the city through its gates. */
const ROADS: { points: P[]; width: number }[] = [
  { points: [[WALL.west + 2, GATES.west[0]], [-82, -10], [-112, -24], [-150, -18], [-200, -40], [-330, -50]], width: 2.4 },
  { points: [[WALL.west + 2, GATES.west[1]], [-84, 38], [-118, 30], [-160, 42], [-220, 34], [-330, 50]], width: 2.4 },
  { points: [[GATES.north, WALL.north + 2], [22, -66]], width: 3.4 },
  { points: [[14, -66], [8, -80], [12, -98], [-2, -128], [-14, -170], [-10, -330]], width: 2.2 },
  { points: [[-100, -76], [-84, -36], [-82, -10], [-80, 14], [-84, 38]], width: 1.6 },
  { points: [[22, -66], [14, -66], [-10, -71], [-38, -74], [-52, -84], [-56, -97]], width: 1.6 },
  { points: [[8, -80], [-30, -98], [-56, -97], [-67, -97], [-100, -76], [-112, -24], [-106, 4], [-118, 30]], width: 1.4 },
  { points: [[12, -98], [34, -112], [42, -150], [38, -330]], width: 1.8 },
];

export const roads = ROADS.map((r) => {
  const curve = new THREE.CatmullRomCurve3(r.points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
  return { width: r.width, points: curve.getSpacedPoints(Math.ceil(curve.getLength() / 4)).map((p): P => [p.x, p.z]) };
});

export function roadDistance(x: number, z: number) {
  let best = Infinity;
  for (const { points } of roads)
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1];
      const dx = points[i][0] - ax;
      const dz = points[i][1] - az;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
  return best;
}

/** Open country: outside the walls, on dry land, away from the shrine. */
export function isCountry(x: number, z: number, margin = 5) {
  if (x > WALL.west - margin && z > WALL.north - margin) return false;
  if (megaraWallDistance(x, z) < margin) return false;
  return landness(x, z) > (inMegara(x, z) ? 7 : 5) && Math.hypot(x - shrine[0], z - shrine[1]) > 12;
}

/** Field grid coordinates to the ground: turned and bent, so no edge is straight for long. */
function bend(u: number, v: number): P {
  const x = u + 7 * Math.sin(v * 0.035 + 1) + 3 * Math.sin(u * 0.05);
  const z = v + 7 * Math.sin(u * 0.03) + 3 * Math.sin(v * 0.045 + 2);
  return [x * 0.95 - z * 0.31, x * 0.31 + z * 0.95];
}

function pickCrop(r: () => number, x: number, z: number): Crop {
  const t = r();
  if (inMegara(x, z)) return t < 0.3 ? "garden" : t < 0.62 ? "olives" : t < 0.76 ? "vines" : t < 0.88 ? "farm" : "barley";
  return t < 0.2 ? "wheat" : t < 0.31 ? "stubble" : t < 0.44 ? "fallow" : t < 0.55 ? "barley" : t < 0.64 ? "pasture" : t < 0.74 ? "vines" : t < 0.86 ? "olives" : "farm";
}

function plan() {
  const r = rng(101);
  const fields: Field[] = [];
  const add = (u0: number, v0: number, u1: number, v1: number) => {
    const w = u1 - u0;
    const h = v1 - v0;
    if (w > 22 || h > 22 || (Math.max(w, h) > 13 && r() < 0.55)) {
      const t = 0.38 + r() * 0.24;
      if (w > h) {
        add(u0, v0, u0 + w * t, v1);
        add(u0 + w * t, v0, u1, v1);
      } else {
        add(u0, v0, u1, v0 + h * t);
        add(u0, v0 + h * t, u1, v1);
      }
      return;
    }
    const gap = 0.45;
    const poly = [bend(u0 + gap, v0 + gap), bend(u1 - gap, v0 + gap), bend(u1 - gap, v1 - gap), bend(u0 + gap, v1 - gap)];
    const center = bend((u0 + u1) / 2, (v0 + v1) / 2);
    if (![...poly, center].every(([x, z]) => isCountry(x, z))) return;
    // Farmland thins out towards the hills
    if (r() < (Math.hypot(center[0] + 12, center[1] + 5) - 130) / 90) return;
    const [a, b] = w > h ? [poly[0], poly[1]] : [poly[1], poly[2]];
    const at = (u: number, v: number) => (w > h ? bend(u0 + (u + 0.5) * w, v0 + (v + 0.5) * h) : bend(u0 + (v + 0.5) * w, v0 + (u + 0.5) * h));
    let crop = pickCrop(r, ...center);
    if (crop === "farm" && (Math.min(w, h) < 8 || roadDistance(...center) < 7)) crop = "garden";
    fields.push({ crop, poly, center, rotY: -Math.atan2(b[1] - a[1], b[0] - a[0]), length: Math.max(w, h), width: Math.min(w, h), at });
  };
  for (let u = -330; u < 180; u += 30) for (let v = -240; v < 200; v += 30) add(u, v, u + 30, v + 30);
  return fields;
}

let cache: Field[] | null = null;
export const countryside = () => (cache ??= plan());
