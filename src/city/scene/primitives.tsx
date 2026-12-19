/*
 * Small building blocks for landmark geometry. Every primitive casts and
 * receives shadows and joins the landmark hover outline.
 */
import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { Highlight } from "@/city/scene/Landmark";

type V3 = [number, number, number];

const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);

/** Axis-aligned box standing on `at` (x, bottom y, z). */
export function Block({
  at,
  size,
  material,
  rotationY = 0,
  outline = true,
}: {
  at: V3;
  size: V3;
  material: THREE.Material;
  rotationY?: number;
  outline?: boolean;
}) {
  return (
    <mesh geometry={unitBox} material={material} position={at} scale={size} rotation={[0, rotationY, 0]} castShadow receiveShadow>
      {outline && <Highlight />}
    </mesh>
  );
}

/** Cylinder standing on `at`. */
export function Drum({
  at,
  radius,
  height,
  material,
  segments = 24,
  top,
}: {
  at: V3;
  radius: number;
  height: number;
  material: THREE.Material;
  segments?: number;
  top?: number;
}) {
  return (
    <mesh position={[at[0], at[1] + height / 2, at[2]]} material={material} castShadow receiveShadow>
      <cylinderGeometry args={[top ?? radius, radius, height, segments]} />
      <Highlight />
    </mesh>
  );
}

const columnGeometry = new THREE.CylinderGeometry(0.85, 1, 1, 12).translate(0, 0.5, 0);

/** A set of identical columns, one draw call. Positions are column bases. */
export function Columns({
  positions,
  radius,
  height,
  material,
}: {
  positions: V3[];
  radius: number;
  height: number;
  material: THREE.Material;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    positions.forEach((p, i) => {
      m.makeScale(radius, height, radius).setPosition(p[0], p[1], p[2]);
      ref.current!.setMatrixAt(i, m);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.computeBoundingSphere();
  }, [positions, radius, height]);
  return (
    <instancedMesh ref={ref} args={[columnGeometry, material, positions.length]} castShadow receiveShadow>
      <Highlight />
    </instancedMesh>
  );
}

/** Column positions along a rectangle's perimeter (a peristyle). */
export function peristyle(cx: number, y: number, cz: number, w: number, d: number, nx: number, nz: number): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < nx; i++) {
    const x = cx - w / 2 + (w * i) / (nx - 1);
    out.push([x, y, cz - d / 2], [x, y, cz + d / 2]);
  }
  for (let j = 1; j < nz - 1; j++) {
    const z = cz - d / 2 + (d * j) / (nz - 1);
    out.push([cx - w / 2, y, z], [cx + w / 2, y, z]);
  }
  return out;
}

/** Column positions along a straight line. */
export function colonnade(from: [number, number], to: [number, number], y: number, n: number): V3[] {
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return [from[0] + (to[0] - from[0]) * t, y, from[1] + (to[1] - from[1]) * t] as V3;
  });
}
