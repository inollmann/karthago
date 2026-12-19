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
export const CUT_HEIGHT = 0.9;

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
bool flatNearWall() {
  for ( int i = 0; i < ${CUT_RECTS}; i ++ ) {
    vec4 r = uCutRooms[ i ];
    if ( flatInside( vFlatPos.xz, r, 0.05 ) ) return false;
  }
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

export function patchMaterial(m: THREE.Material) {
  if (m.userData.flatPatched) return;
  m.userData.flatPatched = true;
  // Single-sided materials get their back drawn as the cap of a cut wall
  const cap = m.side === THREE.FrontSide && !m.transparent;
  if (cap) m.side = THREE.DoubleSide;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFlatPos;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 flatLocal = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          flatLocal = instanceMatrix * flatLocal;
        #endif
        vFlatPos = ( modelMatrix * flatLocal ).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${DECL}`)
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        bool nearWall = uCutHeight < ${FULL_HEIGHT.toFixed(1)} && flatNearWall();
        if ( nearWall && vFlatPos.y > uCutHeight ) discard;
        ${cap ? "if ( ! gl_FrontFacing && ! nearWall ) discard;" : ""}`,
      )
      .replace("#include <lights_fragment_begin>", LIGHTS)
      .replace("#include <tonemapping_fragment>", `${cap ? "if ( ! gl_FrontFacing ) gl_FragColor = vec4( uCap, 1.0 );" : ""}\n#include <tonemapping_fragment>`);
  };
  m.customProgramCacheKey = () => `flat-${cap}`;
  m.needsUpdate = true;
}
