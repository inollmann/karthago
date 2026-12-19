/*
 * Fixed views instead of free flight: the camera always frames the whole storey
 * or one room inside the part of the screen that the panels leave free.
 * Dragging only peeks around; changing the view resets it.
 */
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { isWide, outline, roomById, type RoomId, type V3 } from "@/flat/devices";
import { CUT_HEIGHT, setCutRooms, uniforms } from "@/flat/scene/materials";

export type Insets = { top: number; right: number; bottom: number; left: number };
export type Peek = { yaw: number; tilt: number };

const FOV = 32;
const rad = THREE.MathUtils.degToRad;
/** Small rooms lie between high walls and need a steeper view. */
function tiltFor(room: RoomId | null) {
  if (!room) return 60;
  const [x0, z0, x1, z1] = roomById[room].bounds;
  return Math.min(x1 - x0, z1 - z0) > 3 ? 56 : 58;
}

type Pose = { cx: number; cy: number; cz: number; dist: number; yaw: number; tilt: number; ox: number; oy: number; cut: number };

function corners(room: RoomId | null): V3[] {
  const [x0, z0, x1, z1] = room ? roomById[room].bounds : outline;
  const top = room ? 1.5 : 2.4;
  const out: V3[] = [];
  for (const x of [x0, x1]) for (const z of [z0, z1]) for (const y of [0, top]) out.push([x, y, z]);
  return out;
}

const basis = (yaw: number, tilt: number) => {
  const back = new THREE.Vector3(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt));
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  return { back, right, up: new THREE.Vector3().crossVectors(back, right) };
};

function frame(room: RoomId | null, w: number, h: number, inset: Insets, peek: Peek): Pose {
  const safeW = Math.max(80, w - inset.left - inset.right);
  const safeH = Math.max(80, h - inset.top - inset.bottom);
  // Long side of the home along the long side of the screen
  const yaw = (safeW >= safeH === isWide ? 0 : Math.PI / 2) + peek.yaw;
  const tilt = THREE.MathUtils.clamp(rad(tiltFor(room)) + peek.tilt, rad(32), rad(88));
  const pts = corners(room).map((p) => new THREE.Vector3(...p));
  const c = new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());
  const { back, right, up } = basis(yaw, tilt);
  const px = h / 2 / Math.tan(rad(FOV / 2));
  const extent = (d: number) => {
    const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (const p of pts) {
      const v = p.clone().sub(c);
      const k = px / Math.max(0.1, d - v.dot(back));
      const x = v.dot(right) * k;
      const y = v.dot(up) * k;
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x);
      b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
    }
    return b;
  };
  let near = 3;
  let far = 120;
  for (let i = 0; i < 30; i++) {
    const mid = (near + far) / 2;
    const b = extent(mid);
    if (b.x1 - b.x0 > safeW || b.y1 - b.y0 > safeH) near = mid;
    else far = mid;
  }
  const b = extent(far);
  return {
    cx: c.x, cy: c.y, cz: c.z, dist: far, yaw, tilt,
    ox: inset.left + safeW / 2 - w / 2 - (b.x0 + b.x1) / 2,
    oy: inset.top + safeH / 2 - h / 2 + (b.y0 + b.y1) / 2,
    cut: CUT_HEIGHT,
  };
}

const KEYS = ["cx", "cy", "cz", "dist", "yaw", "tilt", "ox", "oy", "cut"] as const;

export function CameraRig({ room, insets, peek }: { room: RoomId | null; insets: Insets; peek: Peek }) {
  const camera = useThree((s) => s.camera as THREE.PerspectiveCamera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const now = useRef<Pose | null>(null);
  const goal = useRef<Pose | null>(null);

  useEffect(() => {
    goal.current = frame(room, size.width, size.height, insets, peek);
    setCutRooms(room);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!now.current || still) now.current = { ...goal.current };
    invalidate();
  }, [room, size.width, size.height, insets, peek, invalidate]);

  useFrame((_, dt) => {
    const p = now.current;
    const g = goal.current;
    if (!p || !g) return;
    // The first frame after an idle phase reports a huge dt
    const t = 1 - Math.exp(-Math.min(dt, 1 / 30) * 7);
    let moving = false;
    for (const k of KEYS) {
      const d = g[k] - p[k];
      const settled = Math.abs(d) < (k === "ox" || k === "oy" ? 0.3 : 0.002);
      p[k] = settled ? g[k] : p[k] + d * t;
      moving ||= !settled;
    }
    const { back } = basis(p.yaw, p.tilt);
    camera.fov = FOV;
    camera.position.set(p.cx, p.cy, p.cz).addScaledVector(back, p.dist);
    camera.up.set(0, 1, 0);
    camera.lookAt(p.cx, p.cy, p.cz);
    camera.setViewOffset(size.width, size.height, -p.ox, -p.oy, size.width, size.height);
    camera.updateMatrixWorld();
    uniforms.uCutHeight.value = p.cut;
    uniforms.uCutDir.value.set(Math.sin(p.yaw), Math.cos(p.yaw));
    if (moving) invalidate();
  });

  return null;
}
