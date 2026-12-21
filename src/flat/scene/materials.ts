/*
 * Shader additions shared by every material of the model:
 *
 * 1. Lamps have no shadows (too expensive on phones), so each point light is
 *    limited to the floor area of its room. Light therefore never leaks through walls.
 * 2. The walls between the camera and the focused rooms are cut off at
 *    `cutHeight`, like in a doll's house, and their inside is shown as a flat cap.
 */
import * as THREE from "three";
import { isWide, outline, roomById, shownLights, shownRooms, type Rect, type RoomId } from "@/flat/devices";

/** One entry per point light, in the order the scene mounts them */
export const lightSources = shownLights.flatMap((l) => l.sources.map((at) => ({ light: l, at })));
/** Every real-time light costs time on every pixel, and phones run out of uniforms. Further lamps only glow. */
export const MAX_LIGHTS = 20;

/** How far into the wall a lamp still shines, in metres */
const MARGIN = 0.05;
const CEILING = 2.5;
const FULL_HEIGHT = 3;
/** Just above usual window sills, so they stay whole */
export const CUT_HEIGHT = 1.0;

const vec = (r: Rect) => new THREE.Vector4(...r);

/** Shaders need arrays of a fixed length: repeats the last entry */
const fill = (list: Rect[], n: number) => Array.from({ length: n }, (_, i) => vec(list[Math.min(i, list.length - 1)]));

// Rectangles per room; more than one for angled rooms
const PER_ROOM = Math.max(...shownRooms.map((r) => r.area.length));
const lit = lightSources.slice(0, MAX_LIGHTS);
const LIGHT_RECTS = Math.max(1, lit.length) * PER_ROOM;

/** Without a focused room only the outer walls on the side of the camera are cut. */
const frontRects = shownRooms.flatMap((r) => r.area).filter((r) => (isWide ? outline[3] - r[3] : outline[2] - r[2]) < 0.6);
const CUT_RECTS = Math.max(frontRects.length, PER_ROOM);

export const uniforms = {
  uLightRooms: { value: lit.length ? lit.flatMap(({ light }) => fill(roomById[light.room].area, PER_ROOM)) : fill([outline], LIGHT_RECTS) },
  uCutHeight: { value: FULL_HEIGHT },
  uCutRooms: { value: fill(frontRects, CUT_RECTS) },
  /** Horizontal direction from the rooms towards the camera */
  uCutDir: { value: new THREE.Vector2(0, 1) },
  uCap: { value: new THREE.Color("#777") },
};

export function setCutRooms(focus: RoomId | null) {
  uniforms.uCutRooms.value = fill(focus ? roomById[focus].area : frontRects, CUT_RECTS);
}

const DECL = /* glsl */ `
varying vec3 vFlatPos;
varying float vFlatKeep;
uniform vec4 uLightRooms[ ${LIGHT_RECTS} ];
uniform float uCutHeight;
uniform vec4 uCutRooms[ ${CUT_RECTS} ];
uniform vec2 uCutDir;
uniform vec3 uCap;
bool flatInside( vec2 p, vec4 r, float shrink ) {
  return p.x > r.x + shrink && p.y > r.y + shrink && p.x < r.z - shrink && p.y < r.w - shrink;
}
bool flatLitBy( int light ) {
  if ( vFlatPos.y < -0.1 || vFlatPos.y > ${CEILING.toFixed(2)} ) return false;
  for ( int k = 0; k < ${PER_ROOM}; k ++ )
    if ( flatInside( vFlatPos.xz, uLightRooms[ light * ${PER_ROOM} + k ], -${MARGIN.toFixed(2)} ) ) return true;
  return false;
}
// Furniture is only kept whole inside the focused room
bool flatInCut() {
  for ( int i = 0; i < ${CUT_RECTS}; i ++ )
    if ( flatInside( vFlatPos.xz, uCutRooms[ i ], -0.02 ) ) return true;
  return false;
}
bool flatNearWall() {
  bool inside = false, front = true;
  for ( int i = 0; i < ${CUT_RECTS}; i ++ ) {
    vec4 r = uCutRooms[ i ];
    if ( flatInside( vFlatPos.xz, r, 0.05 ) ) inside = true;
    // Still inside 60 cm closer to the camera: not in the band along the front edge
    if ( flatInside( vFlatPos.xz + uCutDir * 0.6, r, 0.05 ) ) front = false;
  }
  // Inside the room only the band along the edge facing the camera is cut, e.g. walls
  // that get thicker into the room; furniture further in keeps its height
  if ( inside ) return front;
  for ( int i = 0; i < ${CUT_RECTS}; i ++ ) {
    vec4 r = uCutRooms[ i ];
    // Walk away from the camera: a wall that stands before the room ends up inside it
    // (2 cm of slack, because side walls lie exactly on the edge of the room)
    for ( int s = 1; s <= 5; s ++ )
      if ( flatInside( vFlatPos.xz - uCutDir * 0.13 * float( s ), r, 0.02 ) ) return true;
  }
  return false;
}
`;

const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(
  "getPointLightInfo( pointLight, geometryPosition, directLight );",
  `getPointLightInfo( pointLight, geometryPosition, directLight );
   directLight.color *= float( flatLitBy( UNROLLED_LOOP_INDEX ) );`,
);

/**
 * `plain` only cuts (for the stencil passes), `plane` is the cap plane and only drawn
 * where walls are cut.
 */
export function patchMaterial(m: THREE.Material, kind: "model" | "plain" | "plane" = "model") {
  if (m.userData.flatPatched) return;
  m.userData.flatPatched = true;
  // Opaque materials get their back drawn as the cap of a cut wall. Materials that were
  // double-sided already (thin planes) keep their back outside the cut zone.
  const cap = kind === "model" && !m.transparent;
  const single = m.side === THREE.FrontSide;
  if (cap) m.side = THREE.DoubleSide;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFlatPos;\nattribute float flatKeep;\nvarying float vFlatKeep;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 flatLocal = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          flatLocal = instanceMatrix * flatLocal;
        #endif
        vFlatPos = ( modelMatrix * flatLocal ).xyz;
        vFlatKeep = flatKeep;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${DECL}`)
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        bool nearWall = uCutHeight < ${FULL_HEIGHT.toFixed(1)} && ( vFlatKeep < 0.5 || ! flatInCut() ) && flatNearWall();
        if ( nearWall && vFlatPos.y > uCutHeight ) discard;
        ${cap && single ? "if ( ! gl_FrontFacing && ! nearWall ) discard;" : ""}
        ${kind === "plane" ? "if ( ! nearWall ) discard;" : ""}`,
      )
      .replace("#include <lights_fragment_begin>", LIGHTS)
      .replace("#include <tonemapping_fragment>", `${cap ? `if ( ! gl_FrontFacing${single ? "" : " && nearWall"} ) gl_FragColor = vec4( uCap, 1.0 );` : ""}\n#include <tonemapping_fragment>`);
  };
  m.customProgramCacheKey = () => `flat-${kind}-${cap}-${single}`;
  m.needsUpdate = true;
}

/** Counts per pixel how often the view ray passes into a cut solid: back faces up, front faces down. */
const stencilPass = (side: THREE.Side, op: THREE.StencilOp) => {
  const m = new THREE.MeshBasicMaterial({
    side, colorWrite: false, depthWrite: false, depthTest: false,
    stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: op, stencilZFail: op, stencilFail: op,
  });
  patchMaterial(m, "plain");
  return m;
};
let passes: THREE.Material[] | null = null;

/**
 * Gives cut walls a solid top: the solids get two stencil passes, then a plane at cut
 * height is drawn where the count is not zero, i.e. where the cut runs through a solid.
 * Flat meshes are left out, because they are not closed and would only disturb the count.
 */
export function addCaps(scene: THREE.Object3D): THREE.Mesh {
  passes ??= [stencilPass(THREE.BackSide, THREE.IncrementWrapStencilOp), stencilPass(THREE.FrontSide, THREE.DecrementWrapStencilOp)];
  const solids: THREE.Mesh[] = [];
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.visible || (o.material as THREE.Material).transparent) return;
    o.geometry.computeBoundingBox();
    const size = o.geometry.boundingBox!.getSize(new THREE.Vector3());
    if (Math.min(size.x, size.y, size.z) > 1e-4) solids.push(o);
  });
  for (const o of solids)
    for (const m of passes) {
      const pass = new THREE.Mesh(o.geometry, m);
      pass.renderOrder = 1;
      pass.raycast = () => {};
      o.add(pass);
    }
  const material = new THREE.MeshBasicMaterial({
    stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc,
    // Back to zero, for the next frame
    stencilZPass: THREE.ZeroStencilOp, stencilZFail: THREE.ZeroStencilOp, stencilFail: THREE.ZeroStencilOp,
  });
  material.color = uniforms.uCap.value;
  material.toneMapped = false;
  patchMaterial(material, "plane");
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000).rotateX(-Math.PI / 2), material);
  plane.renderOrder = 2;
  plane.raycast = () => {};
  plane.onBeforeRender = () => void plane.position.setY(uniforms.uCutHeight.value - 1e-3);
  return plane;
}

/**
 * Marks furniture with the vertex attribute `flatKeep`, so that cuts in the focused room
 * only take walls; furniture in front of it is cut like walls.
 * Each connected part counts as furniture when it stands inside a room, does not reach
 * the ceiling and is not a thin plate (tiles, panels). Everything else, such as walls,
 * windows and wall steps, is cut. Without the attribute everything is cut.
 */
export function markFurniture(scene: THREE.Object3D, scale: number) {
  const shared = new Set<THREE.BufferGeometry>();
  const p = new THREE.Vector3();
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh) return;
    if (shared.has(o.geometry)) o.geometry = o.geometry.clone();
    const g: THREE.BufferGeometry = o.geometry;
    shared.add(g);
    const pos = g.getAttribute("position");
    if (!pos) return;
    const n = pos.count;
    const world = new Float32Array(n * 3);
    // Vertices at the same spot count as one, also when the file splits them
    const key = new Map<string, number>();
    const parent = new Int32Array(n);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const join = (a: number, b: number) => void (parent[find(a)] = find(b));
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).multiplyScalar(scale);
      world.set([p.x, p.y, p.z], i * 3);
      parent[i] = i;
      const k = `${Math.round(p.x * 1000)},${Math.round(p.y * 1000)},${Math.round(p.z * 1000)}`;
      const same = key.get(k);
      if (same === undefined) key.set(k, i);
      else join(i, same);
    }
    const index = g.getIndex();
    const corner = (t: number) => (index ? index.getX(t) : t);
    const corners = index ? index.count : n;
    for (let t = 0; t + 2 < corners; t += 3) {
      join(corner(t), corner(t + 1));
      join(corner(t), corner(t + 2));
    }
    const box = new Map<number, number[]>();
    for (let i = 0; i < n; i++) {
      const root = find(i);
      const b = box.get(root) ?? [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let a = 0; a < 3; a++) {
        b[a] = Math.min(b[a], world[i * 3 + a]);
        b[a + 3] = Math.max(b[a + 3], world[i * 3 + a]);
      }
      box.set(root, b);
    }
    const keep = new Map<number, number>();
    for (const [root, [x0, y0, z0, x1, y1, z1]] of box) {
      const inRoom = shownRooms.some((r) => r.area.some(([a, b, c, d]) => x0 > a - 0.02 && z0 > b - 0.02 && x1 < c + 0.02 && z1 < d + 0.02));
      const plate = Math.min(x1 - x0, z1 - z0) < 0.03 && y1 - y0 > 0.3;
      keep.set(root, +(inRoom && !plate && y1 < CEILING - 0.15));
    }
    const flag = new Float32Array(n);
    for (let i = 0; i < n; i++) flag[i] = keep.get(find(i))!;
    g.setAttribute("flatKeep", new THREE.BufferAttribute(flag, 1));
  });
}
