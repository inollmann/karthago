/*
 * The 3D start page scene. Loaded lazily (three.js is a large chunk).
 *
 * Desktop: free orbit within limits, animated details, hover highlight.
 * Compact (phones/tablets): fixed portrait camera, rendered on demand only,
 * so the scene costs about as much as a static image after the first frame.
 */
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type ComponentRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, OrbitControls, Sky } from "@react-three/drei";
import * as THREE from "three";
import { CitySceneContext, type CitySceneCtx } from "@/city/scene/context";
import { Countryside, Ground, Houses, Quays, Sea, ShipSheds, Ships, Trees, Walls } from "@/city/scene/environment";
import { FOV, bestView, type Insets } from "@/city/scene/framing";
import { Landmarks } from "@/city/scene/landmarks";

/** Space covered by the floating panels of CityPage, in px */
function insets(compact: boolean, width: number): Insets {
  if (compact) return { top: 76, right: 10, bottom: 70, left: 10 };
  return { top: 28, right: 28, bottom: 28, left: Math.min(310, width * 0.28) };
}

type Lighting = {
  sun: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  hemi: [string, string, number];
  fog: string;
  envIntensity: number;
  exposure: number;
};

const DAY: Lighting = {
  sun: [-0.55, 0.62, 0.55],
  sunColor: "#fff1dc",
  sunIntensity: 3.2,
  hemi: ["#cfe3ff", "#b49a72", 0.35],
  fog: "#c9d6dd",
  envIntensity: 0.3,
  exposure: 1,
};

const DUSK: Lighting = {
  sun: [-0.86, 0.13, 0.48],
  sunColor: "#ffae6b",
  sunIntensity: 1.9,
  hemi: ["#7b86b8", "#3d2e28", 0.35],
  fog: "#5d5363",
  envIntensity: 0.35,
  exposure: 0.95,
};

/**
 * Keeps the best view for the window (see framing.ts). Turning or zooming by
 * hand takes over until the page asks for a reset.
 */
function CameraRig({ compact, reset, onMoved }: { compact: boolean; reset: number; onMoved: () => void }) {
  const camera = useThree((s) => s.camera as THREE.PerspectiveCamera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const view = useMemo(() => bestView(size.width, size.height, insets(compact, size.width)), [size.width, size.height, compact]);
  const flying = useRef(false);
  const placed = useRef(false);
  const byHand = useRef(false);

  useLayoutEffect(() => {
    byHand.current = false;
  }, [reset]);

  useLayoutEffect(() => {
    camera.fov = FOV;
    camera.near = view.distance * 0.1;
    camera.far = view.distance * 6;
    const [ox, oy] = view.offset;
    camera.setViewOffset(size.width, size.height, -ox, -oy, size.width, size.height);
    if (!byHand.current) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (compact || still || !placed.current) {
        camera.position.copy(view.position);
        camera.lookAt(view.target);
        controls.current?.target.copy(view.target);
        controls.current?.update();
        placed.current = true;
      } else flying.current = true;
    }
    camera.updateProjectionMatrix();
    invalidate();
  }, [view, reset, compact, size.width, size.height, camera, invalidate]);

  useFrame((_, dt) => {
    const c = controls.current;
    if (!flying.current || !c) return;
    const t = 1 - Math.exp(-Math.min(dt, 0.05) * 5);
    camera.position.lerp(view.position, t);
    c.target.lerp(view.target, t);
    if (camera.position.distanceTo(view.position) < 0.05) flying.current = false;
  });

  if (compact) return null;
  return (
    <OrbitControls
      ref={controls}
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      minDistance={view.distance * 0.3}
      maxDistance={view.distance * 1.15}
      minPolarAngle={0.4}
      maxPolarAngle={1.25}
      rotateSpeed={0.6}
      zoomSpeed={0.8}
      onStart={() => {
        flying.current = false;
        byHand.current = true;
        onMoved();
      }}
    />
  );
}

export default function CityScene({ ctx, reset, onMoved }: { ctx: CitySceneCtx; reset: number; onMoved: () => void }) {
  const L = ctx.dusk ? DUSK : DAY;
  const sunDir = new THREE.Vector3(...L.sun).normalize();
  const sunPos = sunDir.clone().multiplyScalar(160);

  return (
    <Canvas
      shadows
      dpr={ctx.compact ? [1, 1.5] : [1, 2]}
      frameloop={ctx.compact ? "demand" : "always"}
      camera={{ position: [120, 160, 200], fov: FOV, near: 10, far: 1600 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
      }}
      onPointerMissed={() => ctx.setHovered(null)}
    >
      <CitySceneContext.Provider value={ctx}>
        <ExposureSync exposure={L.exposure} />
        <CameraRig compact={ctx.compact} reset={reset} onMoved={onMoved} />
        <color attach="background" args={[L.fog]} />
        <fog attach="fog" args={[L.fog, 330, 900]} />
        <Sky
          distance={1200}
          sunPosition={sunDir.toArray() as [number, number, number]}
          turbidity={ctx.dusk ? 6 : 4}
          rayleigh={ctx.dusk ? 2.6 : 1.2}
          mieCoefficient={0.004}
          mieDirectionalG={0.86}
        />
        <Environment resolution={64} frames={1} environmentIntensity={L.envIntensity}>
          <Sky sunPosition={sunDir.toArray() as [number, number, number]} turbidity={ctx.dusk ? 6 : 4} rayleigh={ctx.dusk ? 2.6 : 1.2} />
        </Environment>
        <hemisphereLight args={[L.hemi[0], L.hemi[1], L.hemi[2]]} />
        <directionalLight
          position={sunPos.toArray() as [number, number, number]}
          color={L.sunColor}
          intensity={L.sunIntensity}
          castShadow
          shadow-mapSize={ctx.compact ? [1536, 1536] : [3072, 3072]}
          shadow-bias={-0.0004}
          shadow-normalBias={0.04}
          shadow-camera-left={-120}
          shadow-camera-right={120}
          shadow-camera-top={120}
          shadow-camera-bottom={-120}
          shadow-camera-near={10}
          shadow-camera-far={400}
        />

        <Suspense fallback={null}>
          <Ground compact={ctx.compact} />
          <Sea dusk={ctx.dusk} />
          <Quays />
          <ShipSheds />
          <Houses />
          <Walls />
          <Countryside />
          <Trees />
          <Ships />
          <Landmarks />
        </Suspense>
      </CitySceneContext.Provider>
    </Canvas>
  );
}

function ExposureSync({ exposure }: { exposure: number }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    gl.toneMappingExposure = exposure;
    invalidate();
  }, [gl, exposure, invalidate]);
  return null;
}
