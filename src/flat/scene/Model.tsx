/*
 * The model of the home: either the user's own file or the simple one built
 * from the rooms. Both get glowing lamps and moving doors and windows.
 */
import { Component, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { lampColor } from "@/flat/color";
import type { FlatState } from "@/flat/client";
import { shownLights, shownOpenings } from "@/flat/devices";
import { HOME_URL, home } from "@/flat/home";
import { buildBoxModel } from "@/flat/scene/BoxModel";
import { MAX_LIGHTS, addCaps, markFurniture, lightSources, patchMaterial } from "@/flat/scene/materials";

type Part = { object: THREE.Object3D; base: THREE.Matrix4 };
export type Prepared = {
  scene: THREE.Group;
  /** Materials that light up, per light id */
  glow: Map<string, THREE.MeshStandardMaterial[]>;
  /** Objects that move, per opening id */
  parts: Map<string, Part[]>;
  /** Cap plane for cut walls, only for model files */
  caps?: THREE.Mesh;
  /** Metres per unit */
  scale: number;
};

function prepareFile(scene: THREE.Group): Prepared {
  if (scene.userData.ready) return scene.userData.ready as Prepared;
  const glow: Prepared["glow"] = new Map();
  const parts: Prepared["parts"] = new Map();
  const hide = home.model!.hide ? new RegExp(home.model!.hide) : null;
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (hide?.test(o.name)) {
      o.visible = false;
      return;
    }
    const light = shownLights.find((l) => l.glow?.test(o.name));
    if (light) {
      o.material = (o.material as THREE.MeshStandardMaterial).clone();
      o.material.emissiveMap = null;
      glow.set(light.id, [...(glow.get(light.id) ?? []), o.material]);
    }
    const opening = shownOpenings.find((d) => d.parts?.test(o.name));
    if (opening) {
      o.matrixAutoUpdate = false;
      parts.set(opening.id, [...(parts.get(opening.id) ?? []), { object: o, base: o.matrix.clone() }]);
    }
    const m = o.material as THREE.MeshStandardMaterial;
    o.castShadow = !m.transparent && !light;
    o.receiveShadow = true;
    patchMaterial(m);
  });
  scene.updateMatrixWorld(true);
  markFurniture(scene, home.model!.scale ?? 1);
  const caps = addCaps(scene);
  return (scene.userData.ready = { scene, caps, glow, parts, scale: home.model!.scale ?? 1 });
}

type ModelProps = { state: FlatState; onReady: () => void };

/** A missing or broken model file must not take the 3D view down. */
class FileBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function Model(props: ModelProps) {
  const simple = <SimpleModel {...props} />;
  if (!home.model) return simple;
  return (
    <FileBoundary fallback={simple}>
      <FileModel {...props} />
    </FileBoundary>
  );
}

function FileModel(props: ModelProps) {
  const gltf = useLoader(GLTFLoader, `${HOME_URL}${home.model!.file}`, (l) => void l.setMeshoptDecoder(MeshoptDecoder));
  return <LiveModel model={useMemo(() => prepareFile(gltf.scene), [gltf])} {...props} />;
}

function SimpleModel(props: ModelProps) {
  return <LiveModel model={useMemo(buildBoxModel, [])} {...props} />;
}

function LiveModel({ model: { scene, caps, glow, parts, scale }, state, onReady }: ModelProps & { model: Prepared }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const angles = useRef<Record<string, number>>({});

  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    onReady();
  }, [gl, onReady]);

  useEffect(() => {
    for (const l of shownLights) {
      const s = state.lights[l.id];
      for (const m of glow.get(l.id) ?? []) {
        m.emissive.set(s.on ? lampColor(s) : "#000000");
        m.emissiveIntensity = s.on ? 0.5 + s.brightness / 100 : 0;
      }
    }
    invalidate();
  }, [state.lights, glow, invalidate]);

  useEffect(() => invalidate(), [state.open, invalidate]);

  useFrame((_, dt) => {
    let moved = false;
    for (const o of shownOpenings) {
      const goal = state.open[o.id] ? o.hinge.angle : 0;
      const old = angles.current[o.id];
      if (old === goal) continue;
      const step = old === undefined ? goal : old + (goal - old) * (1 - Math.exp(-Math.min(dt, 1 / 30) * 8));
      const angle = Math.abs(goal - step) < 0.002 ? goal : step;
      angles.current[o.id] = angle;
      moved = true;
      const [x, y, z] = o.hinge.at.map((v) => v / scale);
      const axis = new THREE.Vector3(+(o.hinge.axis === "x"), +(o.hinge.axis === "y"), +(o.hinge.axis === "z"));
      const turn = new THREE.Matrix4()
        .makeTranslation(x, y, z)
        .multiply(new THREE.Matrix4().makeRotationAxis(axis, angle))
        .multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z));
      for (const p of parts.get(o.id) ?? []) {
        p.object.matrix.multiplyMatrices(turn, p.base);
        p.object.matrixWorldNeedsUpdate = true;
      }
    }
    if (moved) {
      gl.shadowMap.needsUpdate = true;
      invalidate();
    }
  });

  return (
    <>
      <primitive object={scene} scale={scale} />
      {caps && <primitive object={caps} />}
    </>
  );
}

let haloTexture: THREE.Texture | null = null;
function halo() {
  if (haloTexture) return haloTexture;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,.55)");
  r.addColorStop(0.25, "rgba(255,255,255,.2)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return (haloTexture = new THREE.CanvasTexture(c));
}

/** All lamps stay mounted at intensity 0, so switching never recompiles shaders. */
export function Lamps({ state, dark }: { state: FlatState; dark: boolean }) {
  return (
    <>
      {lightSources.map(({ light, at }, i) => {
        const s = state.lights[light.id];
        const level = s.on ? (s.brightness / 100) ** 1.4 : 0;
        const color = lampColor(s);
        // A white lamp looks far less orange to the eye than its colour value does
        const tint = s.color ? color : new THREE.Color(color).lerp(new THREE.Color("#fff"), 0.4);
        return (
          <group key={i} position={at}>
            {i < MAX_LIGHTS && <pointLight color={tint} intensity={light.power * level * (dark ? 1 : 0.6)} decay={2} />}
            {s.on && light.halo && (
              <sprite scale={0.5 + 0.6 * level}>
                <spriteMaterial map={halo()} color={color} blending={THREE.AdditiveBlending} depthWrite={false} opacity={dark ? 0.9 : 0.35} transparent />
              </sprite>
            )}
          </group>
        );
      })}
    </>
  );
}
