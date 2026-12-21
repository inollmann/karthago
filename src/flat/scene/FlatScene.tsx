/*
 * 3D view of the flat. Loaded lazily; renders only on demand, so an idle
 * screen costs nothing.
 */
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Environment, Html, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import type { FlatState } from "@/flat/client";
import { lampColor } from "@/flat/color";
import { outline, shownLights, shownOpenings, sensorValue, shownRooms, type RoomId } from "@/flat/devices";
import { CameraRig, type Insets, type Peek } from "@/flat/scene/CameraRig";
import { uniforms } from "@/flat/scene/materials";
import { Lamps, Model } from "@/flat/scene/Model";
import { Touch, type TouchHandlers } from "@/flat/scene/Touch";
import { Lightbulb, Wind } from "@/components/icons";

type Props = Omit<TouchHandlers, "onDimming"> & {
  state: FlatState;
  room: RoomId | null;
  dark: boolean;
  insets: Insets;
  peek: Peek;
  onReady: () => void;
};

export default function FlatScene({ state, room, dark, insets, peek, onReady, ...handlers }: Props) {
  const [dimming, setDimming] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const done = useCallback(() => {
    setReady(true);
    onReady();
  }, [onReady]);

  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 2]}
      shadows
      camera={{ fov: 32, near: 1, far: 150 }}
      gl={{ antialias: true, alpha: true, stencil: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NeutralToneMapping;
      }}
    >
      <CameraRig room={room} insets={insets} peek={peek} />
      <Touch room={room} brightnessOf={(id) => (state.lights[id].on ? state.lights[id].brightness : 1)} onDimming={setDimming} {...handlers} />
      <Daylight dark={dark} />
      <Suspense fallback={null}>
        <Model state={state} onReady={done} />
      </Suspense>
      <Lamps state={state} dark={dark} />
      {ready && <Markers state={state} room={room} dimming={dimming} />}
    </Canvas>
  );
}

const CENTER = [(outline[0] + outline[2]) / 2, 0, (outline[1] + outline[3]) / 2] as const;
/** Half the diagonal: the shadow map has to cover the home from every side */
const REACH = Math.hypot(outline[2] - outline[0], outline[3] - outline[1]) / 2 + 1;

/** Dark theme: evening, the lamps do the work. Light theme: sun from the south-west. */
function Daylight({ dark }: { dark: boolean }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const target = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    uniforms.uCap.value.set(dark ? "#1b1c20" : "#b9bbbe");
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [dark, gl, invalidate]);
  return (
    <>
      <hemisphereLight args={dark ? ["#aab0c4", "#5a5048", 0.4] : ["#ffffff", "#d8cbbd", 1.5]} />
      <primitive object={target} position={CENTER} />
      <directionalLight
        position={[CENTER[0] + 1.75 * REACH, 2.3 * REACH, CENTER[2] + 1.35 * REACH]}
        target={target}
        color={dark ? "#b9c4e6" : "#fff3e0"}
        intensity={dark ? 0.3 : 1.9}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
        shadow-camera-left={-REACH}
        shadow-camera-right={REACH}
        shadow-camera-top={REACH}
        shadow-camera-bottom={-REACH}
        shadow-camera-near={1}
        shadow-camera-far={5 * REACH}
      />
      {/* Soft panels for glass, metal and mirrors; built here, no HDRI download */}
      <Environment key={String(dark)} resolution={64} frames={1} environmentIntensity={dark ? 0.12 : 0.3}>
        <Lightformer intensity={2} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} />
        <Lightformer intensity={1} position={[5, 2, 0]} rotation-y={-Math.PI / 2} scale={[6, 3, 1]} />
        <Lightformer intensity={0.6} position={[-5, 2, 0]} rotation-y={Math.PI / 2} scale={[6, 3, 1]} />
      </Environment>
    </>
  );
}

const PASSIVE = { pointerEvents: "none" } as const;

/** Labels over the model. Hidden from assistive technology: the panel lists everything. */
function Markers({ state, room, dimming }: { state: FlatState; room: RoomId | null; dimming: string | null }) {
  return (
    <>
      {!room &&
        shownRooms.map((r) => {
          const t = sensorValue(state.sensors, r.sensors.temperature);
          const here = r.sensors.presence && state.presence[r.sensors.presence];
          return (
            <Html key={r.id} position={r.labelAt} center zIndexRange={[4, 0]} style={PASSIVE}>
              <div className="flat-label">
                {here && <span className="flat-label__here" />}
                <span>{r.label}</span>
                {t !== undefined && <span className="flat-label__temp">{t.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}°</span>}
              </div>
            </Html>
          );
        })}
      {shownLights
        .filter((l) => !room || l.room === room)
        .map((l) => {
          const s = state.lights[l.id];
          const active = dimming === l.id;
          return (
            <Html key={l.id} position={l.at} center zIndexRange={active ? [9, 8] : [6, 5]} style={PASSIVE}>
              <div
                className={`flat-lamp ${s.on ? "is-on" : ""} ${room ? "flat-lamp--near" : ""} ${active ? "is-dimming" : ""}`}
                style={{ "--lamp": lampColor(s) } as React.CSSProperties}
              >
                {active ? `${s.brightness} %` : room && <Lightbulb />}
              </div>
            </Html>
          );
        })}
      {!room &&
        shownOpenings
        .filter((o) => state.open[o.id] && o.window)
        .map((o) => (
          <Html key={o.id} position={o.at} center zIndexRange={[6, 5]} style={PASSIVE}>
            <div className="flat-open">
              <Wind />
              offen
            </div>
          </Html>
        ))}
    </>
  );
}
