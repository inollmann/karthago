/*
 * The non-interactive world: terrain, sea, houses, farmland, walls, harbour
 * works, trees and ships. Repeated elements are instanced (one draw call each).
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useFrame } from "@react-three/fiber";
import { materials } from "@/city/scene/materials";
import { countryside, isCountry, roadDistance, roads } from "@/city/scene/countryside";
import { EXTENT, paintGround } from "@/city/scene/ground";
import { streetPlan } from "@/city/scene/streets";
import { rng, waterNormalTexture } from "@/city/scene/textures";
import {
  BASIN_DEPTH,
  BYRSA,
  CHANNEL_INNER,
  CHANNEL_OUTER,
  MEGARA_WALL,
  KOTHON,
  TRADE_HARBOUR,
  WALL,
  eastCoastX,
  heightAt,
  southCoastZ,
} from "@/city/scene/terrain";
import { buildingById } from "@/city/buildings";

/* Generic instancing --------------------------------------------------- */

type Inst = { pos: [number, number, number]; scale: [number, number, number]; rotY?: number; color?: string };

function Instanced({
  geometry,
  material,
  items,
  shadows = true,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  items: Inst[];
  shadows?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Color();
    items.forEach((it, i) => {
      q.setFromAxisAngle(up, it.rotY ?? 0);
      m.compose(new THREE.Vector3(...it.pos), q, new THREE.Vector3(...it.scale));
      mesh.setMatrixAt(i, m);
      if (it.color) mesh.setColorAt(i, c.set(it.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, items.length]}
      castShadow={shadows}
      receiveShadow
      raycast={() => null}
    />
  );
}

const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);

/* Terrain ---------------------------------------------------------------- */

/** Grid line positions: fine over the city, growing coarser towards the ridges. */
function spread(i: number) {
  const n = Math.abs(i);
  return Math.sign(i) * (n <= 125 ? n * 0.85 : 106.25 + (n - 125) * 0.85 + (n - 125) ** 2 * 0.0176);
}

export function Ground({ compact }: { compact: boolean }) {
  const geometry = useMemo(() => {
    const half = 220; // spread(220) reaches the edge of the painted map
    const g = new THREE.PlaneGeometry(half * 2, half * 2, half * 2, half * 2);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = spread(p.getX(i));
      const z = spread(p.getZ(i));
      p.setXYZ(i, x, heightAt(x, z), z);
      uv.setXY(i, (x + EXTENT) / (2 * EXTENT), 1 - (z + EXTENT) / (2 * EXTENT));
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const map = useMemo(() => paintGround(compact ? 2048 : 4096), [compact]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh geometry={geometry} receiveShadow raycast={() => null}>
      <meshStandardMaterial map={map} roughness={1} />
    </mesh>
  );
}

export function Sea({ dusk }: { dusk: boolean }) {
  const normalMap = useMemo(waterNormalTexture, []);
  useFrame((_, dt) => {
    normalMap.offset.x += dt * 0.004;
    normalMap.offset.y += dt * 0.0025;
  });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow raycast={() => null}>
      <planeGeometry args={[1400, 1400]} />
      <meshStandardMaterial
        color={dusk ? "#1d3d4d" : "#4b93a3"}
        roughness={0.18}
        metalness={0.05}
        normalMap={normalMap}
        normalScale={new THREE.Vector2(0.18, 0.18)}
      />
    </mesh>
  );
}

/* Harbour works ---------------------------------------------------------- */

export function Quays() {
  const mat = materials();
  const top = 0.95;
  const bottom = BASIN_DEPTH - 0.2;
  const h = top - bottom;
  const T = TRADE_HARBOUR;
  const CI = CHANNEL_INNER;
  const CO = CHANNEL_OUTER;
  // Quay walls of the commercial harbour and both channels (x0, z0, x1, z1)
  const walls: [number, number, number, number][] = [
    [T.x0, T.z0, CI.x0, T.z0],
    [CI.x1, T.z0, T.x1, T.z0],
    [T.x0, T.z1, CO.x0, T.z1],
    [CO.x1, T.z1, T.x1, T.z1],
    [T.x0, T.z0, T.x0, T.z1],
    [T.x1, T.z0, T.x1, T.z1],
    [CI.x0, CI.z0 + 1.2, CI.x0, T.z0],
    [CI.x1, CI.z0 + 1.2, CI.x1, T.z0],
    [CO.x0, T.z1, CO.x0, CO.z1 - 2],
    [CO.x1, T.z1, CO.x1, CO.z1 - 2],
  ];
  return (
    <group>
      {walls.map(([x0, z0, x1, z1], i) => {
        const len = Math.hypot(x1 - x0, z1 - z0) + 0.6;
        return (
          <mesh
            key={i}
            geometry={box}
            material={mat.stone}
            position={[(x0 + x1) / 2, bottom, (z0 + z1) / 2]}
            scale={[x0 === x1 ? 0.6 : len, h, x0 === x1 ? len : 0.6]}
            receiveShadow
            castShadow
            raycast={() => null}
          />
        );
      })}
      {/* Kothon: circular quay */}
      <mesh position={[KOTHON.x, bottom + h / 2, KOTHON.z]} receiveShadow raycast={() => null}>
        <cylinderGeometry args={[KOTHON.r, KOTHON.r, h, 72, 1, true]} />
        <meshStandardMaterial map={mat.stone.map} color="#e2d3b4" side={THREE.BackSide} roughness={0.9} />
      </mesh>
    </group>
  );
}

/**
 * The ring building around the naval harbour: covered ship sheds under one
 * continuous roof, open to the water through a row of arches. A gap is left
 * for the channel to the commercial harbour (due south).
 */
export function ShipSheds() {
  const mat = materials();
  const R = KOTHON.r + 0.15;
  const depth = 3.6;
  const height = 2.3;
  const gap = Math.asin(3 / R);
  const ring = useMemo(() => {
    const profile = [
      new THREE.Vector2(R, 0.5),
      new THREE.Vector2(R + depth, 0.5),
      new THREE.Vector2(R + depth, height),
      new THREE.Vector2(R + depth - 0.4, height + 0.55),
      new THREE.Vector2(R + 0.4, height + 0.55),
      new THREE.Vector2(R, height),
      new THREE.Vector2(R, 0.5),
    ];
    // Lathe angle 0 points to +z (south): start/end around the channel gap
    return new THREE.LatheGeometry(profile, 72, gap, Math.PI * 2 - gap * 2);
  }, [R, gap]);
  const arches = useMemo<Inst[]>(() => {
    const out: Inst[] = [];
    const n = 44;
    for (let i = 0; i < n; i++) {
      const a = gap + 0.06 + ((Math.PI * 2 - gap * 2 - 0.12) * (i + 0.5)) / n;
      out.push({
        pos: [KOTHON.x + Math.sin(a) * (R - 0.02), 0.5, KOTHON.z + Math.cos(a) * (R - 0.02)],
        scale: [0.75, 1.35, 0.08],
        rotY: a,
      });
    }
    return out;
  }, [R, gap]);
  return (
    <>
      <mesh geometry={ring} position={[KOTHON.x, 0, KOTHON.z]} castShadow receiveShadow raycast={() => null}>
        <meshStandardMaterial map={mat.plaster.map} color="#efe3cc" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <Instanced geometry={box} material={mat.shadow} items={arches} shadows={false} />
    </>
  );
}

/* Houses ------------------------------------------------------------------ */

// Whitewash, sand and ochre tones, as in the painted reconstructions
const HOUSE_COLORS = [
  "#f6f2ea", "#f1e9da", "#efe2c8", "#ead3ad", "#e6c49a", "#e9cfa8", "#f0dcc0", "#e3b98e",
];

/** Flat roof behind a low parapet, as a unit cube standing on the ground */
const houseGeometry = (() => {
  const s = new THREE.Shape([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)));
  s.holes.push(new THREE.Path([[-0.42, -0.42], [-0.42, 0.42], [0.42, 0.42], [0.42, -0.42]].map(([x, y]) => new THREE.Vector2(x, y))));
  const walls = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).rotateX(-Math.PI / 2);
  const roof = new THREE.PlaneGeometry(0.86, 0.86).rotateX(-Math.PI / 2).translate(0, 0.9, 0);
  return mergeGeometries([walls, roof.toNonIndexed()])!;
})();

/** Position relative to a building turned by rotY */
const local = (x: number, z: number, rotY: number, dx: number, dz: number): [number, number] => [
  x + Math.cos(rotY) * dx + Math.sin(rotY) * dz,
  z - Math.sin(rotY) * dx + Math.cos(rotY) * dz,
];

export function Houses() {
  const { bodies, uppers, openings } = useMemo(() => {
    const bodies: Inst[] = [];
    const uppers: Inst[] = [];
    const openings: Inst[] = [];
    for (const { at, ground, rotY, w, d, h, v } of streetPlan().houses) {
      const [x, z] = at;
      const color = HOUSE_COLORS[Math.floor(v * 97) % HOUSE_COLORS.length];
      bodies.push({ pos: [x, ground - 0.5, z], scale: [w, h + 0.5, d], rotY, color });
      if (v < 0.4) {
        const side = v < 0.2 ? -1 : 1;
        const [ux, uz] = local(x, z, rotY, side * w * 0.24, -d * 0.2);
        uppers.push({ pos: [ux, ground + h - 0.25, uz], scale: [w * 0.5, 1.35, d * 0.56], rotY, color });
      }
      const front = d / 2 + 0.01;
      const [dx, dz] = local(x, z, rotY, (v - 0.5) * w * 0.4, front);
      openings.push({ pos: [dx, heightAt(dx, dz), dz], scale: [0.42, 0.85, 0.04], rotY });
      if (h > 2.1)
        for (const side of [-0.3, 0.3]) {
          const [wx, wz] = local(x, z, rotY, side * w, front);
          openings.push({ pos: [wx, ground + h - 0.85, wz], scale: [0.26, 0.32, 0.04], rotY });
        }
    }
    return { bodies, uppers, openings };
  }, []);
  const mat = materials();
  return (
    <>
      <Instanced geometry={houseGeometry} material={mat.house} items={bodies} />
      <Instanced geometry={houseGeometry} material={mat.house} items={uppers} />
      <Instanced geometry={box} material={mat.shadow} items={openings} shadows={false} />
    </>
  );
}

/* Countryside ------------------------------------------------------------- */

/** Gable roof as a unit prism, ridge along x */
const gableGeometry = (() => {
  const s = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
  return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(Math.PI / 2);
})();
const stackGeometry = new THREE.SphereGeometry(1, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);

/** Farmsteads, vines, hedges and flocks on the fields planned in countryside.ts */
export function Countryside() {
  const { blocks, gables, stacks, rows, sheep } = useMemo(() => {
    const r = rng(211);
    const blocks: Inst[] = [];
    const gables: Inst[] = [];
    const stacks: Inst[] = [];
    const rows: Inst[] = [];
    const sheep: Inst[] = [];
    for (const f of countryside()) {
      const [cx, cz] = f.center;
      if (f.crop === "vines") {
        const n = Math.floor(f.width / 1.5);
        for (let i = 0; i < n; i++) {
          // Split each row so that it follows the ground
          for (const u of [-0.3, 0, 0.3]) {
            const [x, z] = f.at(u, ((i + 0.5) / n - 0.5) * 0.9);
            rows.push({ pos: [x, heightAt(x, z) - 0.15, z], scale: [f.length * 0.27, 0.75, 0.5], rotY: f.rotY, color: r() < 0.5 ? "#6f8443" : "#7c8f4c" });
          }
        }
      } else if (f.crop === "garden") {
        for (let i = 0; i < 9; i++) {
          const [x, z] = f.at((r() - 0.5) * 0.85, (r() - 0.5) * 0.85);
          rows.push({ pos: [x, heightAt(x, z) - 0.1, z], scale: [1.2 + r() * 1.6, 0.45, 0.8], rotY: f.rotY, color: "#5f7a3c" });
        }
      } else if (f.crop === "pasture") {
        const [hx, hz] = f.at((r() - 0.5) * 0.4, (r() - 0.5) * 0.4);
        for (let i = 0; i < 12; i++) {
          const x = hx + (r() - 0.5) * 6;
          const z = hz + (r() - 0.5) * 5;
          sheep.push({ pos: [x, heightAt(x, z) + 0.1, z], scale: [0.42, 0.4, 0.26], rotY: r() * 6 });
        }
      } else if (f.crop === "stubble" || f.crop === "wheat") {
        if (f.crop === "stubble")
          for (let i = 0; i < 6; i++) {
            const [x, z] = f.at((i % 3) * 0.28 - 0.28, i < 3 ? -0.22 : 0.22);
            stacks.push({ pos: [x, heightAt(x, z) - 0.1, z], scale: [0.7, 1.25, 0.7], color: "#d9bb66" });
          }
      } else if (f.crop === "farm") {
        // House, wing and barn around a walled yard
        const g = Math.min(...f.poly.map(([x, z]) => heightAt(x, z)), heightAt(cx, cz)) - 0.4;
        const put = (dx: number, dz: number, w: number, h: number, d: number, color: string, turn = 0) => {
          const [x, z] = local(cx, cz, f.rotY, dx, dz);
          const y = Math.max(g, heightAt(x, z) - 0.6);
          blocks.push({ pos: [x, y, z], scale: [w, h + 0.6, d], rotY: f.rotY + turn, color });
          return [x, y + h + 0.6, z] as [number, number, number];
        };
        put(-2.2, -2.2, 4.2, 2.3, 2.6, "#f1e9da");
        put(-3, 0.6, 2.4, 1.8, 3, "#ead3ad");
        const barn = put(2.6, -0.4, 2.8, 1.8, 5.4, "#dcbf93");
        gables.push({ pos: barn, scale: [5.8, 1.2, 3.2], rotY: f.rotY + Math.PI / 2 });
        put(0, 3.5, 8, 0.8, 0.3, "#e6cda2");
        put(-4.4, 1.2, 0.3, 0.8, 4.8, "#e6cda2");
        for (let i = 0; i < 3; i++) {
          const [x, z] = local(cx, cz, f.rotY, 5.4, -2 + i * 1.9);
          stacks.push({ pos: [x, heightAt(x, z) - 0.1, z], scale: [0.8, 1.5, 0.8], color: "#d6b660" });
        }
      }
      // Hedges along some field edges
      if (f.crop !== "farm" && r() < 0.4) {
        const side = r() < 0.5 ? -0.5 : 0.5;
        for (let u = -0.45; u <= 0.45; u += 1.7 / f.length) {
          if (r() < 0.25) continue;
          const [x, z] = f.at(u, side);
          if (roadDistance(x, z) < 2) continue;
          stacks.push({ pos: [x, heightAt(x, z) - 0.1, z], scale: [0.9 + r() * 0.4, 0.7 + r() * 0.7, 0.7], rotY: f.rotY, color: r() < 0.5 ? "#66773f" : "#748347" });
        }
      }
    }
    return { blocks, gables, stacks, rows, sheep };
  }, []);
  const mat = materials();
  return (
    <>
      <Instanced geometry={houseGeometry} material={mat.house} items={blocks} />
      <Instanced geometry={gableGeometry} material={mat.roof} items={gables} />
      <Instanced geometry={stackGeometry} material={mat.growth} items={stacks} />
      <Instanced geometry={box} material={mat.growth} items={rows} />
      <Instanced geometry={stackGeometry} material={mat.linen} items={sheep} shadows={false} />
    </>
  );
}

/* City walls -------------------------------------------------------------- */

type WallRun = {
  points: [number, number][];
  h: number;
  t: number;
  /** Leave out segments whose centre is within this predicate (harbour entrance) */
  gap?: (x: number, z: number) => boolean;
};

type Gate = { at: [number, number]; rotY: number; h: number };
/** Half the width a gatehouse takes out of the wall */
const GATE_HALF = 3.6;

/** Every place where a road crosses a wall gets a gatehouse. */
function gatesOf(runs: WallRun[]): Gate[] {
  const out: Gate[] = [];
  for (const run of runs)
    for (let k = 1; k < run.points.length; k++) {
      const [ax, az] = run.points[k - 1];
      const [dx, dz] = [run.points[k][0] - ax, run.points[k][1] - az];
      for (const { points } of roads)
        for (let i = 1; i < points.length; i++) {
          const [px, pz] = points[i - 1];
          const [ex, ez] = [points[i][0] - px, points[i][1] - pz];
          const det = dx * ez - dz * ex;
          if (Math.abs(det) < 1e-6) continue;
          const t = ((px - ax) * ez - (pz - az) * ex) / det;
          const u = ((px - ax) * dz - (pz - az) * dx) / det;
          if (t < 0 || t > 1 || u < 0 || u > 1) continue;
          const at: [number, number] = [ax + dx * t, az + dz * t];
          if (out.every((g) => Math.hypot(g.at[0] - at[0], g.at[1] - at[1]) > GATE_HALF * 2)) out.push({ at, rotY: -Math.atan2(dz, dx), h: run.h });
        }
    }
  return out;
}

/** Polyline of the sea wall, a fixed distance inland from the shore. */
function seaWallPoints(): [number, number][] {
  const o = WALL.coastOffset;
  const pts: [number, number][] = [];
  // East shore from the outer wall of Megara southwards, until it meets the south shore
  let z = MEGARA_WALL[MEGARA_WALL.length - 1][1];
  for (; z < 80; z += 4) {
    const x = eastCoastX(z) - o;
    if (z > southCoastZ(x) - o) break;
    pts.push([x, z]);
  }
  // South shore, east → west
  for (let x = pts[pts.length - 1][0]; x > WALL.west; x -= 4) pts.push([x, southCoastZ(x) - o]);
  pts.push([WALL.west, southCoastZ(WALL.west) - o]);
  return pts;
}

export function Walls() {
  const { segments, towers, doors, arches } = useMemo(() => {
    const segments: Inst[] = [];
    const towers: Inst[] = [];
    const doors: Inst[] = [];
    const arches: Inst[] = [];
    const sea = seaWallPoints();
    const runs: WallRun[] = [
      // The massive land wall across the isthmus
      {
        points: [[WALL.west, WALL.north], [WALL.west, sea[sea.length - 1][1]]],
        h: 4,
        t: 1.8,
      },
      // It continues as the outer wall around the gardens of Megara
      { points: MEGARA_WALL, h: 3.6, t: 1.6 },
      // Inner wall between the city and Megara
      {
        points: [[WALL.west, WALL.north], [eastCoastX(WALL.north) - WALL.coastOffset, WALL.north]],
        h: 3,
        t: 1.2,
      },
      // Sea wall with the entrance of the commercial harbour
      {
        points: sea,
        h: 2.8,
        t: 1.2,
        gap: (x, z) => x > CHANNEL_OUTER.x0 - 0.4 && x < CHANNEL_OUTER.x1 + 0.4 && z > TRADE_HARBOUR.z1,
      },
    ];
    const gates = gatesOf(runs.slice(0, 3));
    for (const { at, rotY, h } of gates) {
      const [x, z] = at;
      const g = heightAt(x, z);
      const put = (list: Inst[], dx: number, y: number, w: number, height: number, d: number) => {
        const [px, pz] = local(x, z, rotY, dx, 0);
        list.push({ pos: [px, g + y, pz], scale: [w, height, d], rotY });
      };
      // Two towers, a chamber above the passage and the closed leaves of the gate
      for (const side of [-1, 1]) {
        put(towers, side * 2.55, -1, 2.5, h + 3.4, 3.4);
        put(doors, side * 0.64, 0, 1.22, 2.5, 0.3);
      }
      put(segments, 0, 2.5, 2.8, h - 0.9, 2.4);
      // Dark reveal of the passage, so the leaves read as set back
      put(arches, 0, 2.3, 2.6, 0.22, 2.42);
    }
    for (const run of runs) {
      let sinceTower = 99;
      for (let k = 1; k < run.points.length; k++) {
        const [ax, az] = run.points[k - 1];
        const [bx, bz] = run.points[k];
        const len = Math.hypot(bx - ax, bz - az);
        const n = Math.max(1, Math.ceil(len / 1.5));
        const rot = -Math.atan2(bz - az, bx - ax);
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n;
          const x = ax + (bx - ax) * t;
          const z = az + (bz - az) * t;
          sinceTower += len / n;
          if (gates.some((q) => Math.hypot(q.at[0] - x, q.at[1] - z) < GATE_HALF)) {
            sinceTower = 4; // the gatehouse brings its own towers
            continue;
          }
          if (run.gap?.(x, z)) {
            sinceTower = 99; // force towers flanking the gap
            continue;
          }
          const g = Math.max(heightAt(x, z), 0.3);
          segments.push({ pos: [x, g - 1, z], scale: [len / n + 0.15, run.h + 1, run.t], rotY: rot });
          if (sinceTower > 14) {
            towers.push({ pos: [x, g - 1, z], scale: [run.t + 1.3, run.h + 2.3, run.t + 1.3], rotY: rot });
            sinceTower = 0;
          }
        }
      }
    }
    return { segments, towers, doors, arches };
  }, []);
  const mat = materials();
  return (
    <>
      <Instanced geometry={box} material={mat.plaster} items={segments} />
      <Instanced geometry={box} material={mat.plaster} items={towers} />
      <Instanced geometry={box} material={mat.wood} items={doors} />
      <Instanced geometry={box} material={mat.shadow} items={arches} shadows={false} />
    </>
  );
}

/* Trees --------------------------------------------------------------------- */

const crownGeometry = new THREE.IcosahedronGeometry(1, 1).translate(0, 1, 0);
const cypressGeometry = new THREE.ConeGeometry(1, 1, 8).translate(0, 0.5, 0);
const trunkGeometry = new THREE.CylinderGeometry(0.5, 0.7, 1, 6).translate(0, 0.5, 0);

export function Trees() {
  const { olives, cypresses, trunks } = useMemo(() => {
    const r = rng(19);
    const olives: Inst[] = [];
    const cypresses: Inst[] = [];
    const trunks: Inst[] = [];
    const olive = (x: number, z: number, s = 1) => {
      const g = heightAt(x, z);
      const sz = (0.9 + r() * 0.5) * s;
      trunks.push({ pos: [x, g - 0.2, z], scale: [0.25 * sz, 1.0 * sz, 0.25 * sz] });
      olives.push({ pos: [x, g + 0.4 * sz, z], scale: [1.3 * sz, 0.85 * sz, 1.3 * sz], rotY: r() * 6, color: r() < 0.5 ? "#7a8a4f" : "#8a9659" });
    };
    const cypress = (x: number, z: number, _s?: number) => {
      const g = heightAt(x, z);
      cypresses.push({ pos: [x, g - 0.2, z], scale: [0.7, 4.5 + r() * 1.5, 0.7], color: "#46603a" });
    };
    const shrine = buildingById.megara.at;
    // Olive groves, and single trees around farms and gardens
    for (const f of countryside()) {
      if (f.crop === "olives") {
        const nu = Math.max(2, Math.round(f.length / 3.4));
        const nv = Math.max(2, Math.round(f.width / 3.4));
        for (let i = 0; i < nu; i++)
          for (let j = 0; j < nv; j++) {
            if (r() < 0.08) continue;
            const [x, z] = f.at(((i + 0.5) / nu - 0.5) * 0.95 + (r() - 0.5) * 0.03, ((j + 0.5) / nv - 0.5) * 0.95 + (r() - 0.5) * 0.03);
            if (roadDistance(x, z) > 2.6) olive(x, z, 0.85);
          }
      } else if (f.crop === "farm" || f.crop === "garden") {
        for (const [u, v] of [[-0.44, -0.42], [0.44, -0.4], [0.42, 0.42]]) {
          const [x, z] = f.at(u, v);
          if (r() < 0.75 && roadDistance(x, z) > 2.6) (f.crop === "farm" ? cypress : olive)(x, z);
        }
      }
    }
    // Scrub and pines on the hills
    for (let i = 0; i < 900; i++) {
      const a = Math.PI * (0.8 + r() * 0.95);
      const d = 120 + r() * 190;
      const x = -12 + Math.cos(a) * d;
      const z = -5 + Math.sin(a) * d;
      if (!isCountry(x, z) || roadDistance(x, z) < 4 || r() > (d - 100) / 90) continue;
      olive(x, z, 0.8 + r() * 0.9);
    }
    for (const [x, z] of streetPlan().gardens) (r() < 0.3 ? cypress : olive)(x, z, 0.7);
    // Cypress avenue from the north gate to the shrine
    for (let z = WALL.north - 3; z > shrine[1] + 8; z -= 2.6) {
      cypress(shrine[0] - 3.4, z);
      cypress(shrine[0] + 3.4, z);
    }
    // Cypress ring around the shrine, open towards the avenue
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3;
      if (Math.sin(a) > 0.7) continue;
      cypress(shrine[0] + Math.cos(a) * 7.5, shrine[1] + Math.sin(a) * 7.5);
    }
    // Trees on the Byrsa: at the edge of the precinct and along the slopes
    for (let i = 0; i < 34; i++) {
      const a = r() * Math.PI * 2;
      const d = BYRSA.plateau + 0.5 + r() * 2.5;
      const x = BYRSA.x + Math.cos(a) * d;
      const z = BYRSA.z + Math.sin(a) * d;
      if (Math.abs(x - BYRSA.x) < 5 && z > BYRSA.z) continue; // keep the stair free
      if (r() < 0.55) cypress(x, z);
      else olive(x, z, 0.8);
    }
    return { olives, cypresses, trunks };
  }, []);
  const mat = materials();
  return (
    <>
      <Instanced geometry={crownGeometry} material={mat.foliage} items={olives} />
      <Instanced geometry={cypressGeometry} material={mat.cypress} items={cypresses} />
      <Instanced geometry={trunkGeometry} material={mat.trunk} items={trunks} />
    </>
  );
}

/* Ships ----------------------------------------------------------------------- */

const hullGeometry = (() => {
  const s = new THREE.Shape();
  s.moveTo(-3, 0.9);
  s.quadraticCurveTo(-2.6, 0, -1.6, -0.1);
  s.lineTo(1.8, -0.1);
  s.quadraticCurveTo(2.9, 0.1, 3.3, 1.2);
  s.lineTo(2.4, 0.75);
  s.lineTo(-2.4, 0.75);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.35, bevelSegments: 2 });
  g.translate(0, 0, -0.75);
  return g;
})();

export function Ship({ at, rotY = 0, sail = true }: { at: [number, number]; rotY?: number; sail?: boolean }) {
  const mat = materials();
  return (
    <group position={[at[0], -0.25, at[1]]} rotation={[0, rotY, 0]} scale={0.8}>
      <mesh geometry={hullGeometry} material={mat.wood} castShadow receiveShadow raycast={() => null} />
      <mesh position={[0.2, 2.6, 0]} material={mat.darkWood} castShadow raycast={() => null}>
        <cylinderGeometry args={[0.07, 0.09, 4, 6]} />
      </mesh>
      {sail && (
        <mesh position={[0.25, 3, 0]} rotation={[0, Math.PI / 2, 0]} material={mat.linen} castShadow raycast={() => null}>
          <planeGeometry args={[2.8, 2.2, 1, 1]} />
        </mesh>
      )}
    </group>
  );
}

const SHIPS: { at: [number, number]; rotY: number; sail?: boolean }[] = [
  // Moored along both quays of the commercial harbour
  { at: [0.4, 40], rotY: Math.PI / 2 },
  { at: [0.4, 46], rotY: Math.PI / 2, sail: false },
  { at: [0.4, 53], rotY: Math.PI / 2 + 0.05 },
  { at: [7.6, 43], rotY: -Math.PI / 2, sail: false },
  { at: [7.6, 49.5], rotY: -Math.PI / 2 },
  { at: [7.6, 56], rotY: -Math.PI / 2, sail: false },
  // Warships in the Kothon
  { at: [KOTHON.x - 6.2, KOTHON.z - 2], rotY: 1.3, sail: false },
  { at: [KOTHON.x + 5.6, KOTHON.z + 3], rotY: -1.9, sail: false },
  { at: [KOTHON.x + 1, KOTHON.z - 6.3], rotY: 0.1, sail: false },
  // At sea
  { at: [44, 30], rotY: 1.9 },
  { at: [52, 8], rotY: 1.5 },
  { at: [38, 58], rotY: 2.4 },
  { at: [60, 45], rotY: 1.2 },
  { at: [14, 80], rotY: 1.1 },
];

export function Ships() {
  return (
    <>
      {SHIPS.map((s, i) => (
        <Ship key={i} at={s.at} rotY={s.rotY} sail={s.sail ?? true} />
      ))}
    </>
  );
}
