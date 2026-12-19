/*
 * Finds the view that shows as much city as possible in the current window.
 *
 * For a range of directions and angles the camera moves in until all
 * landmarks just fit into the area beside the panels. The walls and outer
 * quarters may run off the edges. Each candidate is scored by what fills the
 * window: city counts most, a strip of sea and some farmland are welcome.
 */
import * as THREE from "three";
import { buildings } from "@/city/buildings";
import { CHANNEL_OUTER, WALL, heightAt, landness } from "@/city/scene/terrain";

export type Insets = { top: number; right: number; bottom: number; left: number };
export type View = { position: THREE.Vector3; target: THREE.Vector3; distance: number; /** Shift of the image centre in px */ offset: [number, number] };

export const FOV = 30;
const rad = THREE.MathUtils.degToRad;

/** Half width of the area that must stay visible around each landmark */
const RADIUS = { byrsa: 9, handelshafen: 10, admiralitaet: 12, agora: 11, markt: 7, megara: 5, hannibal: 6, neubau: 6 };

const points = buildings.flatMap((b) => {
  const [x, z] = b.at;
  const r = RADIUS[b.id];
  const y = Math.max(0, heightAt(x, z));
  return [[-r, -r], [r, -r], [-r, r], [r, r]].flatMap(([dx, dz]) => [new THREE.Vector3(x + dx, y, z + dz), new THREE.Vector3(x + dx * 0.5, y + b.labelHeight * 0.8, z + dz * 0.5)]);
});

// The harbour entrance with a little open sea in front of it
for (const x of [CHANNEL_OUTER.x0 - 1, CHANNEL_OUTER.x1 + 1]) points.push(new THREE.Vector3(x, 0, CHANNEL_OUTER.z1 + 5));

function candidate(w: number, h: number, inset: Insets, azimuth: number, tilt: number) {
  const safeW = w - inset.left - inset.right;
  const safeH = h - inset.top - inset.bottom;
  const back = new THREE.Vector3(Math.sin(azimuth) * Math.cos(tilt), Math.sin(tilt), Math.cos(azimuth) * Math.cos(tilt));
  const right = new THREE.Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
  const up = new THREE.Vector3().crossVectors(back, right);
  const ahead = new THREE.Vector3(-Math.sin(azimuth), 0, -Math.cos(azimuth));
  const px = h / 2 / Math.tan(rad(FOV / 2));
  const target = new THREE.Vector3(-8, 3, -8);
  const v = new THREE.Vector3();
  const bounds = (d: number) => {
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const p of points) {
      v.subVectors(p, target);
      const s = px / Math.max(1, d - v.dot(back));
      const x = v.dot(right) * s;
      const y = v.dot(up) * s;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    return { x0, x1, y0, y1 };
  };
  let distance = 300;
  // Centring moves the target, which changes the fit; a few rounds settle it
  for (let round = 0; round < 6; round++) {
    let near = 70;
    let far = 700;
    for (let i = 0; i < 16; i++) {
      const mid = (near + far) / 2;
      const b = bounds(mid);
      if (b.x1 - b.x0 > safeW || b.y1 - b.y0 > safeH) near = mid;
      else far = mid;
    }
    distance = far;
    const b = bounds(distance);
    target.addScaledVector(right, (((b.x0 + b.x1) / 2) * distance) / px);
    target.addScaledVector(ahead, (((b.y0 + b.y1) / 2) * distance) / px / Math.sin(tilt));
  }
  const offset: [number, number] = [inset.left + safeW / 2 - w / 2, inset.top + safeH / 2 - h / 2];
  const position = target.clone().addScaledVector(back, distance);

  // What does the window show?
  let city = 0;
  let sea = 0;
  let land = 0;
  const NX = 16;
  const NY = 12;
  for (let i = 0; i < NX; i++)
    for (let j = 0; j < NY; j++) {
      const sx = ((i + 0.5) / NX) * w - w / 2 - offset[0];
      const sy = h / 2 - ((j + 0.5) / NY) * h + offset[1];
      v.copy(back).multiplyScalar(-px).addScaledVector(right, sx).addScaledVector(up, sy);
      if (v.y >= 0) continue; // sky
      const t = (2 - position.y) / v.y;
      const x = position.x + v.x * t;
      const z = position.z + v.z * t;
      if (landness(x, z) < 0) sea++;
      else if (x > WALL.west && z > WALL.north) city++;
      else if (Math.hypot(x, z) < 220) land++;
    }
  const n = NX * NY;
  const score =
    city / n + 0.5 * Math.min(sea / n, 0.2) + 0.35 * Math.min(land / n, 0.25) -
    // Too steep a view turns the city into a map
    1.1 * Math.max(0, tilt - rad(w < h ? 52 : 38));
  return { view: { position, target, distance, offset } satisfies View, score };
}

export function bestView(w: number, h: number, inset: Insets): View {
  let best: ReturnType<typeof candidate> | null = null;
  // Landscape windows keep the painted view from the sea in the south-east
  for (let az = w > h * 1.2 ? 28 : 0; az <= 64; az += 4)
    for (let tilt = 30; tilt <= 60; tilt += 3) {
      const c = candidate(w, h, inset, rad(az), rad(tilt));
      if (!best || c.score > best.score) best = c;
    }
  return best!.view;
}
