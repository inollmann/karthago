/*
 * Direct control in the 3D view.
 *
 * tap a lamp         switch it
 * hold a lamp        open its details; keep holding and slide to dim
 * tap a room         fly there
 * drag anywhere else peek around
 *
 * Lamps are hit by screen distance, not by their tiny geometry, so every lamp
 * has a finger-sized target and the closest one wins.
 */
import { useEffect, useRef } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { shownLights, shownRooms, type LightDef, type RoomId } from "@/flat/devices";

const HIT_RADIUS = { mouse: 20, touch: 30 };
const HOLD_MS = 350;
const MOVE_PX = 5;
/** Pixels of sliding for the full brightness range */
const DIM_RANGE = 180;

export type TouchHandlers = {
  onToggle: (id: string) => void;
  onDim: (id: string, brightness: number) => void;
  onDimming: (id: string | null) => void;
  onDetails: (id: string) => void;
  onRoom: (id: RoomId) => void;
  onPeek: (dx: number, dy: number) => void;
};

export function Touch({ room, brightnessOf, ...h }: TouchHandlers & { room: RoomId | null; brightnessOf: (id: string) => number }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const latest = useRef({ ...h, room, brightnessOf });
  useEffect(() => {
    latest.current = { ...h, room, brightnessOf };
  });

  useEffect(() => {
    const el = gl.domElement;
    type Press = { id: number; x: number; y: number; lx: number; ly: number; at: number; lamp: LightDef | null; mode: "press" | "hold" | "dim" | "peek"; start: number; timer: number };
    let press: Press | null = null;

    const local = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
    };
    const lampAt = (e: PointerEvent) => {
      const p = local(e);
      let best: LightDef | null = null;
      let dist = e.pointerType === "mouse" ? HIT_RADIUS.mouse : HIT_RADIUS.touch;
      for (const l of shownLights) {
        if (latest.current.room && l.room !== latest.current.room) continue;
        const v = new THREE.Vector3(...l.at).project(camera);
        const d = Math.hypot(((v.x + 1) / 2) * p.w - p.x, ((1 - v.y) / 2) * p.h - p.y);
        if (d < dist) [best, dist] = [l, d];
      }
      return best;
    };
    const roomAt = (e: PointerEvent) => {
      const p = local(e);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((p.x / p.w) * 2 - 1, 1 - (p.y / p.h) * 2), camera);
      const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.4), new THREE.Vector3());
      return hit && shownRooms.find((r) => r.area.some(([x0, z0, x1, z1]) => hit.x > x0 && hit.x < x1 && hit.z > z0 && hit.z < z1));
    };

    const down = (e: PointerEvent) => {
      if (press || e.button !== 0) return;
      const lamp = lampAt(e);
      el.setPointerCapture(e.pointerId);
      const p: Press = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, at: performance.now(), lamp, mode: "press", start: 0, timer: 0 };
      if (lamp)
        p.timer = window.setTimeout(() => {
          p.mode = "hold";
          p.start = latest.current.brightnessOf(lamp.id);
          navigator.vibrate?.(12);
          if (lamp.dim) latest.current.onDimming(lamp.id);
        }, HOLD_MS);
      press = p;
    };
    const move = (e: PointerEvent) => {
      const p = press;
      if (!p) {
        if (e.pointerType === "mouse") el.style.cursor = lampAt(e) || (!latest.current.room && roomAt(e)) ? "pointer" : "grab";
        return;
      }
      if (p.id !== e.pointerId) return;
      const far = Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_PX;
      if (p.mode === "press" && far) {
        window.clearTimeout(p.timer);
        p.mode = "peek";
      } else if (p.mode === "hold" && far && p.lamp?.dim) p.mode = "dim";
      if (p.mode === "dim") latest.current.onDim(p.lamp!.id, THREE.MathUtils.clamp(Math.round(p.start + ((p.y - e.clientY) / DIM_RANGE) * 100), 1, 100));
      if (p.mode === "peek") latest.current.onPeek(e.clientX - p.lx, e.clientY - p.ly);
      p.lx = e.clientX;
      p.ly = e.clientY;
    };
    const end = (e: PointerEvent) => {
      const p = press;
      if (!p || p.id !== e.pointerId) return;
      press = null;
      window.clearTimeout(p.timer);
      latest.current.onDimming(null);
      if (e.type === "pointercancel") return;
      if (p.mode === "hold" && p.lamp) latest.current.onDetails(p.lamp.id);
      if (p.mode !== "press") return;
      if (p.lamp) latest.current.onToggle(p.lamp.id);
      else if (performance.now() - p.at < HOLD_MS) {
        const r = roomAt(e);
        if (r && r.id !== latest.current.room) latest.current.onRoom(r.id);
      }
    };
    const menu = (e: Event) => e.preventDefault();

    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("contextmenu", menu);
    return () => {
      window.clearTimeout(press?.timer);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
      el.removeEventListener("contextmenu", menu);
    };
  }, [gl, camera]);

  return null;
}
