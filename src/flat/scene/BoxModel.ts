/*
 * The simple model: floors, walls, doors, windows, lamps and furniture boxes,
 * built from home.json. It stands in when there is no own 3D model, so nobody
 * needs Blender to use the module.
 *
 * Walls are whatever lies within WALL of a room but in no room. The plan is
 * cut into a grid along every edge, so angled rooms and shared walls need no
 * special cases.
 */
import * as THREE from "three";
import { home } from "@/flat/home";
import { roomById, shownLights, shownOpenings, shownRooms, isShown, wallAt, type Rect } from "@/flat/devices";
import { patchMaterial } from "@/flat/scene/materials";
import type { Prepared } from "@/flat/scene/Model";

const WALL = 0.16;
const HEIGHT = 2.5;
/** Openings cut this far to both sides of their centre, enough for any wall */
const REACH = 0.25;
const FLOOR = "#c2a27c";

const paint = (color: string, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });

type Block = { rect: Rect; y0: number; y1: number };
type Cut = { rect: Rect; bottom: number; top: number };

const inside = (r: Rect, x: number, z: number) => x > r[0] && x < r[2] && z > r[1] && z < r[3];

/** Sorted, without values closer than a millimetre */
const steps = (values: number[]) => values.sort((a, b) => a - b).filter((v, i, all) => i === 0 || v - all[i - 1] > 0.001);

/** Joins neighbouring boxes of the same height, so that fewer seams show */
function merge(list: Block[]) {
  for (const [a, b, c, d] of [[0, 2, 1, 3], [1, 3, 0, 2]] as const) {
    list.sort((p, q) => p.y0 - q.y0 || p.y1 - q.y1 || p.rect[c] - q.rect[c] || p.rect[d] - q.rect[d] || p.rect[a] - q.rect[a]);
    const out: Block[] = [];
    for (const block of list) {
      const last = out[out.length - 1];
      const same = last && last.y0 === block.y0 && last.y1 === block.y1 && last.rect[c] === block.rect[c] && last.rect[d] === block.rect[d];
      if (same && last.rect[b] === block.rect[a]) last.rect[b] = block.rect[b];
      else out.push({ ...block, rect: [...block.rect] });
    }
    list = out;
  }
  return list;
}

function boxes(list: Block[], material: THREE.Material) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, list.length);
  const m = new THREE.Matrix4();
  list.forEach(({ rect: [x0, z0, x1, z1], y0, y1 }, i) => {
    m.makeScale(x1 - x0, y1 - y0, z1 - z0).setPosition((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    mesh.setMatrixAt(i, m);
  });
  mesh.computeBoundingSphere();
  return mesh;
}

export function buildBoxModel(): Prepared {
  const scene = new THREE.Group();
  const glow: Prepared["glow"] = new Map();
  const parts: Prepared["parts"] = new Map();
  const add = (mesh: THREE.Mesh, solid = true) => {
    mesh.castShadow = solid;
    mesh.receiveShadow = true;
    patchMaterial(mesh.material as THREE.Material);
    scene.add(mesh);
  };

  const rects = shownRooms.flatMap((r) => r.area);
  const grown = rects.map(([x0, z0, x1, z1]): Rect => [x0 - WALL, z0 - WALL, x1 + WALL, z1 + WALL]);
  const cutOut = (along: "x" | "z", [x, , z]: readonly number[], width: number, bottom: number, top: number): Cut => ({
    rect: along === "x" ? [x - width / 2, z - REACH, x + width / 2, z + REACH] : [x - REACH, z - width / 2, x + REACH, z + width / 2],
    bottom,
    top,
  });
  const cuts = [
    ...shownOpenings.map((o) => cutOut(o.along, o.at, o.width, o.bottom, o.top)),
    ...(home.passages ?? []).filter((p) => isShown(p.room)).map((p) => cutOut(wallAt(p.room, p.at).along, p.at, p.width ?? 0.9, 0, p.top ?? 2.05)),
  ];

  const all = [...rects, ...grown, ...cuts.map((c) => c.rect)];
  const xs = steps(all.flatMap((r) => [r[0], r[2]]));
  const zs = steps(all.flatMap((r) => [r[1], r[3]]));
  const walls: Block[] = [];
  const sills: Block[] = [];
  for (let i = 1; i < xs.length; i++)
    for (let j = 1; j < zs.length; j++) {
      const rect: Rect = [xs[i - 1], zs[j - 1], xs[i], zs[j]];
      const x = (rect[0] + rect[2]) / 2;
      const z = (rect[1] + rect[3]) / 2;
      if (rects.some((r) => inside(r, x, z)) || !grown.some((r) => inside(r, x, z))) continue;
      sills.push({ rect, y0: -0.06, y1: 0 });
      const cut = cuts.find((c) => inside(c.rect, x, z));
      if (!cut) walls.push({ rect, y0: 0, y1: HEIGHT });
      else {
        if (cut.bottom > 0) walls.push({ rect, y0: 0, y1: cut.bottom });
        if (cut.top < HEIGHT) walls.push({ rect, y0: cut.top, y1: HEIGHT });
      }
    }
  add(boxes(merge(walls), paint("#ece8e1")));
  add(boxes(merge(sills), paint("#b9b2a6")), false);
  for (const r of shownRooms) add(boxes(r.area.map((rect) => ({ rect, y0: -0.06, y1: 0 })), paint(r.floorColor ?? FLOOR, 0.7)), false);
  for (const f of home.furniture ?? []) {
    const from = f.from ?? 0;
    add(boxes([{ rect: f.area, y0: from, y1: Math.max(f.height, from + 0.01) }], paint(f.color ?? "#b7aea1")));
  }

  for (const o of shownOpenings) {
    const height = o.top - o.bottom;
    const leaf = new THREE.Group();
    const thick = 0.05;
    const bar = (across: number, up: number, w: number, h: number, d: number, material: THREE.Material) => {
      const mesh = new THREE.Mesh(o.along === "x" ? new THREE.BoxGeometry(w, h, d) : new THREE.BoxGeometry(d, h, w), material);
      mesh.position.set(o.along === "x" ? across : 0, up, o.along === "x" ? 0 : across);
      mesh.castShadow = !material.transparent;
      mesh.receiveShadow = true;
      patchMaterial(material);
      leaf.add(mesh);
    };
    if (o.window) {
      const frame = paint("#f4f3f0", 0.5);
      const glass = new THREE.MeshStandardMaterial({ color: "#a9cbd8", roughness: 0.1, transparent: true, opacity: 0.35, depthWrite: false });
      for (const side of [-1, 1]) {
        bar(side * (o.width / 2 - 0.035), 0, 0.07, height, thick, frame);
        bar(0, side * (height / 2 - 0.035), o.width, 0.07, thick, frame);
      }
      bar(0, 0, o.width - 0.14, height - 0.14, 0.015, glass);
    } else bar(0, 0, o.width, height, thick, paint("#8a6645", 0.6));
    leaf.position.set(o.at[0], (o.bottom + o.top) / 2, o.at[2]);
    leaf.updateMatrix();
    leaf.matrixAutoUpdate = false;
    scene.add(leaf);
    parts.set(o.id, [{ object: leaf, base: leaf.matrix.clone() }]);
  }

  for (const l of shownLights) {
    const material = paint("#f3efe6", 0.4);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 20, 14), material);
    bulb.position.set(...l.at);
    add(bulb, false);
    glow.set(l.id, [material]);
    // Standing and hanging lamps need something that holds them
    const hanging = l.at[1] > 1.8;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, hanging ? HEIGHT - l.at[1] : l.at[1], 8), paint("#4a4743"));
    stem.position.set(l.at[0], hanging ? (HEIGHT + l.at[1]) / 2 : l.at[1] / 2, l.at[2]);
    const [x0, z0, x1, z1] = roomById[l.room].bounds;
    if (!hanging || inside([x0 + 0.5, z0 + 0.5, x1 - 0.5, z1 - 0.5], l.at[0], l.at[2])) add(stem);
  }
  return { scene, glow, parts, scale: 1 };
}
