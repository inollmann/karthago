/*
 * Interactive wrapper for a landmark: pointer handling, hover outline and
 * the floating label. Every mesh inside should render <Highlight /> as a
 * child so it gets outlined while the landmark is highlighted.
 *
 * Landmarks consist of many separate parts with gaps between them. An
 * invisible hit volume (HIT) joins them, so the pointer never falls through a
 * colonnade. Leaving is also delayed briefly, because react-three-fiber
 * reports a "pointer out" whenever the pointer changes from part to part.
 */
import { useContext, useEffect, useRef, type ReactNode } from "react";
import { Html, Outlines } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import { Vector3, type Camera, type Object3D } from "three";
import { buildingById, type BuildingId } from "@/city/buildings";
import { heightAt } from "@/city/scene/terrain";
import { ACCENT } from "@/city/status";
import { HighlightContext, useCityScene } from "@/city/scene/context";

export function Highlight() {
  const on = useContext(HighlightContext);
  // drei applies the pixel-space offset when `screenspace` is false (its flag is
  // inverted), so the default gives a constant ~2.5 px outline.
  return on ? <Outlines thickness={2.5} color={ACCENT} toneMapped={false} /> : null;
}

/** A press counts as a click only if it is short and the pointer barely moved,
 *  so rotating the view or holding the button never opens a module. */
const CLICK_MAX_MS = 350;
const CLICK_MAX_PX = 5;

type Volume = { size: [number, number, number]; shift?: [number, number, number]; round?: boolean };

/** Hit volumes relative to the landmark's ground point; the shift moves the bottom centre */
const HIT: Record<BuildingId, Volume[]> = {
  byrsa: [{ size: [12, 8.5, 18], shift: [0, 0, 0] }],
  handelshafen: [{ size: [17, 2.8, 26], shift: [0, 0, 0] }, { size: [4, 8, 4], shift: [4, 0, 15.2] }],
  admiralitaet: [{ size: [26.6, 2.9, 26.6], round: true }, { size: [7, 8, 7], round: true }],
  agora: [{ size: [22, 4.6, 16], shift: [-1, 0, 0.4] }],
  markt: [{ size: [15, 3, 12] }],
  megara: [{ size: [6.5, 4.6, 10], shift: [0, 0, 1] }],
  hannibal: [{ size: [11, 6.8, 11] }],
  neubau: [{ size: [12, 5, 7], shift: [0.5, 0, 0] }, { size: [4, 8.5, 2.5], shift: [3, 0, -1] }],
};

/** Distance of the label to the edges of the view, in pixels */
const EDGE = 12;
const point = new Vector3();

/** Where the centre of the label goes: at its landmark, but always completely inside the view */
function labelPosition(label: HTMLElement | null, anchor: Object3D, camera: Camera, view: { width: number; height: number }) {
  point.setFromMatrixPosition(anchor.matrixWorld).project(camera);
  const keep = (at: number, length: number, room: number) => {
    const half = length / 2 + EDGE;
    return half * 2 > room ? room / 2 : Math.min(Math.max(at, half), room - half);
  };
  return [
    keep(((point.x + 1) / 2) * view.width, label?.offsetWidth ?? 0, view.width),
    keep(((1 - point.y) / 2) * view.height, label?.offsetHeight ?? 0, view.height),
  ];
}

const LEAVE_MS = 120;
/** Shared by all landmarks: entering one cancels the pending leave of another */
let leaving = 0;

export function Landmark({ id, children }: { id: BuildingId; children: ReactNode }) {
  const { highlighted, setHovered, activate, state, compact } = useCityScene();
  const def = buildingById[id];
  const on = highlighted === id;
  const [x, z] = def.at;
  const { module, status } = state[id];

  // Also runs on every move, so a stray "out" can never leave the state wrong
  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (compact) return;
    window.clearTimeout(leaving);
    setHovered(id);
    document.body.style.cursor = "pointer";
  };
  const out = () => {
    if (compact) return;
    window.clearTimeout(leaving);
    leaving = window.setTimeout(() => {
      setHovered(null);
      document.body.style.cursor = "";
    }, LEAVE_MS);
  };
  useEffect(() => () => window.clearTimeout(leaving), []);
  const label = useRef<HTMLDivElement>(null);
  const pressedAt = useRef(0);
  const down = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    pressedAt.current = performance.now();
  };
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const held = performance.now() - pressedAt.current;
    if (e.delta > CLICK_MAX_PX || held > CLICK_MAX_MS) return;
    activate(id);
  };

  return (
    <HighlightContext.Provider value={on}>
      <group onPointerOver={over} onPointerMove={over} onPointerOut={out} onPointerDown={down} onClick={click}>
        {children}
        {HIT[id].map(({ size, shift = [0, 0, 0], round }, i) => (
          <mesh key={i} visible={false} position={[x + shift[0], heightAt(x, z) + shift[1] + size[1] / 2, z + shift[2]]}>
            {round ? <cylinderGeometry args={[size[0] / 2, size[0] / 2, size[1], 32]} /> : <boxGeometry args={size} />}
          </mesh>
        ))}
      </group>
      {on && !compact && (
        <Html
          position={[x, heightAt(x, z) + def.labelHeight, z]}
          center
          zIndexRange={[30, 0]}
          style={{ pointerEvents: "none" }}
          calculatePosition={(anchor, camera, view) => labelPosition(label.current, anchor, camera, view)}
        >
          <div className="city-label" ref={label}>
            <span className="city-label__module">{module?.label ?? "Kein Modul"}</span>
            <span className="city-label__name">{def.name}</span>
            <span className="city-label__status">
              <span className="city-label__dot" style={{ background: status.color }} />
              {status.text}
            </span>
          </div>
        </Html>
      )}
    </HighlightContext.Provider>
  );
}
