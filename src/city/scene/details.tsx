/*
 * Status details: small, animated elements built into landmarks that carry
 * a module's live state through their colour (fire, banners, pennants).
 */
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

/* Fire ---------------------------------------------------------------- */

const flameGeometry = (() => {
  // Teardrop profile, rotated around the y axis
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const r = Math.sin(Math.PI * Math.pow(t, 0.7)) * (1 - t) ** 0.6 * 0.5;
    pts.push(new THREE.Vector2(r, t));
  }
  return new THREE.LatheGeometry(pts, 18);
})();

type FlameProps = {
  position: [number, number, number];
  color: string;
  /** Overall size multiplier */
  size?: number;
  /** Unlit fires show only a faint ember glow */
  lit?: boolean;
  /** Light the surroundings (disabled for the smallest fires) */
  light?: boolean;
  intensity?: number;
};

export function Flame({ position, color, size = 1, lit = true, light = true, intensity = 1 }: FlameProps) {
  const outer = useRef<THREE.Mesh>(null);
  const inner = useRef<THREE.Mesh>(null);
  const lamp = useRef<THREE.PointLight>(null);
  const phase = useMemo(() => Math.random() * 100, []);
  const colors = useMemo(() => {
    const c = new THREE.Color(color);
    return { outer: c, inner: c.clone().lerp(new THREE.Color("#fff6e0"), 0.55) };
  }, [color]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase;
    const f = 1 + 0.14 * Math.sin(t * 9.1) + 0.08 * Math.sin(t * 17.3) + 0.05 * Math.sin(t * 31.7);
    if (outer.current) {
      outer.current.scale.set(size * (1.05 - 0.06 * f), size * 1.6 * f, size * (1.05 - 0.06 * f));
      outer.current.rotation.z = 0.06 * Math.sin(t * 3.3);
    }
    if (inner.current) inner.current.scale.set(size * 0.55, size * 1.05 * (2 - f * 0.9), size * 0.55);
    if (lamp.current) lamp.current.intensity = intensity * 14 * size * (0.85 + 0.15 * f);
  });

  if (!lit) {
    return (
      <mesh position={position} scale={[size * 0.5, size * 0.12, size * 0.5]}>
        <sphereGeometry args={[0.5, 10, 6]} />
        <meshBasicMaterial color={colors.outer} transparent opacity={0.45} toneMapped={false} />
      </mesh>
    );
  }

  return (
    <group position={position}>
      <mesh ref={outer} geometry={flameGeometry} scale={[size, size * 1.6, size]}>
        <meshBasicMaterial
          color={colors.outer}
          transparent
          opacity={0.75}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={inner} geometry={flameGeometry} scale={[size * 0.55, size, size * 0.55]}>
        <meshBasicMaterial
          color={colors.inner}
          transparent
          opacity={0.9}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {light && <pointLight ref={lamp} color={colors.outer} distance={14 * size} decay={1.6} position={[0, size * 0.8, 0]} />}
    </group>
  );
}

/* Cloth --------------------------------------------------------------- */

type ClothProps = {
  /** Point where the cloth is attached */
  position: [number, number, number];
  rotationY?: number;
  width: number;
  height: number;
  color: string;
  /** flag: attached at the left edge, waves horizontally.
   *  hanging: attached at the top edge, sways gently. */
  mode: "flag" | "hanging";
  /** Swallow-tail / pennant cut: narrows the free end to a point */
  pennant?: boolean;
};

export function Cloth({ position, rotationY = 0, width, height, color, mode, pennant = false }: ClothProps) {
  const ref = useRef<THREE.Mesh>(null);
  const phase = useMemo(() => Math.random() * 10, []);
  const geom = useMemo(() => {
    const g = new THREE.PlaneGeometry(width, height, 10, 6);
    // Anchor: flags at their left edge, hanging cloth at its top edge
    if (mode === "flag") g.translate(width / 2, -height / 2, 0);
    else g.translate(0, -height / 2, 0);
    if (pennant) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) / width;
        const v = (p.getY(i) + height / 2) / height; // -0.5..0.5 around the centre line
        p.setY(i, -height / 2 + v * height * (1 - u * 0.92));
      }
    }
    g.userData.base = Float32Array.from(g.attributes.position.array);
    return g;
  }, [width, height, mode, pennant]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase;
    const p = geom.attributes.position;
    const base = geom.userData.base as Float32Array;
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 3];
      const y = base[i * 3 + 1];
      if (mode === "flag") {
        const u = x / width;
        p.setZ(i, Math.sin(u * 5 - t * 4.2) * 0.22 * width * u * 0.35);
      } else {
        const v = -y / height;
        p.setZ(i, Math.sin(t * 1.4 + x * 0.8) * 0.08 * height * v * v);
      }
    }
    p.needsUpdate = true;
    geom.computeVertexNormals();
  });

  return (
    <mesh ref={ref} geometry={geom} position={position} rotation={[0, rotationY, 0]} castShadow>
      <meshStandardMaterial color={color} side={THREE.DoubleSide} roughness={0.85} />
    </mesh>
  );
}
