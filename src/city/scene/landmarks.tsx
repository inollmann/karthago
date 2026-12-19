/*
 * The eight landmarks. Each one sits at its BuildingDef position, is wrapped
 * in <Landmark> for interaction and carries its status detail.
 *
 * The forms follow the general look of Hellenistic-Punic architecture shown
 * in common reconstructions (podium temples with Egyptian-style cornices,
 * whitewashed plaster, sandstone ashlar), simplified to clean volumes.
 */
import { useMemo } from "react";
import { buildingById } from "@/city/buildings";
import { LINEN } from "@/city/status";
import { Landmark } from "@/city/scene/Landmark";
import { useCityScene } from "@/city/scene/context";
import { materials } from "@/city/scene/materials";
import { Block, Columns, Drum, colonnade, peristyle } from "@/city/scene/primitives";
import { Cloth, Flame } from "@/city/scene/details";
import { BYRSA, CHANNEL_OUTER, KOTHON, TRADE_HARBOUR, heightAt } from "@/city/scene/terrain";

/* Byrsa: Temple of Eshmun ---------------------------------------------- */

function Byrsa() {
  const mat = materials();
  const { status } = useCityScene().state.byrsa;
  const { x, z } = BYRSA;
  const y = BYRSA.top + 0.5;
  const podiumH = 1.6;
  const top = y + podiumH;
  const colH = 4.2;

  const cols = useMemo(() => peristyle(x, top, z - 1.5, 9, 13, 6, 8), [x, z, top]);

  // Monumental stair down the south face of the hill
  const steps = useMemo(() => {
    const out: { z: number; y: number }[] = [];
    for (let s = z + 6.5; heightAt(x, s) > 1.3; s += 0.9) out.push({ z: s, y: heightAt(x, s) });
    return out;
  }, [x, z]);

  return (
    <Landmark id="byrsa">
      {/* Podium and front terrace */}
      <Block at={[x, y - 1, z - 1.5]} size={[12, podiumH + 1, 16]} material={mat.stone} />
      <Block at={[x, y - 1, z + 7.5]} size={[9, 1.2, 3]} material={mat.stone} />
      {/* Cella */}
      <Block at={[x, top, z - 2.5]} size={[6, colH, 9]} material={mat.plaster} />
      <Block at={[x, top, z + 2.05]} size={[1.6, 2.6, 0.1]} material={mat.shadow} outline={false} />
      <Columns positions={cols} radius={0.32} height={colH} material={mat.plaster} />
      {/* Entablature and cavetto cornice */}
      <Block at={[x, top + colH, z - 1.5]} size={[10, 0.7, 14]} material={mat.plaster} />
      <Block at={[x, top + colH + 0.7, z - 1.5]} size={[10.8, 0.45, 14.8]} material={mat.ochre} />
      <Block at={[x, top + colH + 1.15, z - 1.5]} size={[9.4, 0.5, 13.4]} material={mat.plaster} />
      {/* Stair */}
      {steps.map((s, i) => (
        <Block key={i} at={[x, s.y - 1.2, s.z]} size={[6, 1.3, 0.95]} material={mat.stone} outline={false} />
      ))}
      {/* Altar with the sacred fire */}
      <Block at={[x, y + 0.2, z + 7.6]} size={[1.6, 1, 1.2]} material={mat.plaster} />
      <Flame position={[x, y + 1.2, z + 7.6]} color={status.color} size={0.85} lit={status.active} />
    </Landmark>
  );
}

/* Trade harbour --------------------------------------------------------- */

function TradeHarbour() {
  const mat = materials();
  const { status } = useCityScene().state.handelshafen;
  const T = TRADE_HARBOUR;
  const g = 0.6;
  // Warehouses with tiled roofs along both quays, as in the reconstructions
  const sheds = useMemo(() => {
    const out: { x: number; z: number; w: number }[] = [];
    for (let i = 0; i < 4; i++) out.push({ x: T.x0 - 3, z: T.z0 + 3 + i * 5.6, w: 4.6 });
    for (let i = 0; i < 3; i++) out.push({ x: T.x1 + 3, z: T.z0 + 6 + i * 6.4, w: 5.4 });
    return out;
  }, [T]);
  const tower: [number, number] = [CHANNEL_OUTER.x1 + 2.4, T.z1 + 3.2];
  return (
    <Landmark id="handelshafen">
      {sheds.map((s, i) => (
        <group key={i}>
          <Block at={[s.x, g, s.z]} size={[3.6, 2.3, s.w]} material={mat.ochre} />
          <Block at={[s.x, g + 2.3, s.z]} size={[3.9, 0.3, s.w + 0.3]} material={mat.roof} />
        </group>
      ))}
      {/* Customs tower at the harbour mouth */}
      <Block at={[tower[0], g, tower[1]]} size={[2.6, 5.2, 2.6]} material={mat.stone} />
      <Block at={[tower[0], g + 5.2, tower[1]]} size={[3.1, 0.4, 3.1]} material={mat.plaster} />
      <Drum at={[tower[0] + 0.8, g + 5.6, tower[1] - 0.8]} radius={0.06} height={3.2} material={mat.darkWood} segments={6} />
      <Cloth position={[tower[0] + 0.8, g + 8.7, tower[1] - 0.8]} rotationY={-0.4} width={2.2} height={1.2} color={status.color} mode="flag" />
    </Landmark>
  );
}

/* Admiralty island in the Kothon ----------------------------------------- */

function Admiralty() {
  const mat = materials();
  const { status } = useCityScene().state.admiralitaet;
  const { x, z } = KOTHON;
  const g = 0.9;
  // The island's colonnade (covered ship sheds) with the command tower above
  const ring = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const a = (i / 18) * Math.PI * 2;
        return [x + Math.sin(a) * 3.05, g, z + Math.cos(a) * 3.05] as [number, number, number];
      }),
    [x, z],
  );
  return (
    <Landmark id="admiralitaet">
      <Drum at={[x, -1.8, z]} radius={KOTHON.island} height={2.75} material={mat.stone} segments={40} />
      <Drum at={[x, g, z]} radius={2.2} height={1.7} material={mat.ochre} segments={32} />
      <Columns positions={ring} radius={0.16} height={1.7} material={mat.plaster} />
      <Drum at={[x, g + 1.7, z]} radius={3.45} height={0.35} material={mat.plaster} segments={40} />
      <Drum at={[x, g + 2.05, z]} radius={1.05} height={3} material={mat.plaster} segments={24} />
      <Drum at={[x, g + 5.05, z]} radius={1.3} height={0.35} material={mat.ochre} segments={24} />
      <Drum at={[x, g + 5.4, z]} radius={0.5} height={0.4} material={mat.bronze} segments={16} top={0.7} />
      <Flame position={[x, g + 5.8, z]} color={status.color} size={0.8} lit={status.active} intensity={1.3} />
    </Landmark>
  );
}

/* Agora with stoa ------------------------------------------------------------ */

function Agora() {
  const mat = materials();
  const { status } = useCityScene().state.agora;
  const [x, z] = buildingById.agora.at;
  const g = heightAt(x, z);
  const colH = 3.2;
  const front = useMemo(() => colonnade([x - 8, z - 3.5], [x + 8, z - 3.5], g + 0.3, 9), [x, z, g]);
  const side = useMemo(() => colonnade([x - 8, z - 1.5], [x - 8, z + 6], g + 0.3, 4), [x, z, g]);
  const bannerColor = status.active ? status.color : LINEN;
  const bannerCount = status.active ? 4 : 2;
  return (
    <Landmark id="agora">
      <Block at={[x, g - 0.6, z + 1]} size={[19, 0.9, 15]} material={mat.paving} />
      {/* L-shaped stoa: back wall, colonnade, roof */}
      <Block at={[x, g + 0.3, z - 6.2]} size={[17.6, colH + 0.4, 0.6]} material={mat.ochre} />
      <Block at={[x - 10.6, g + 0.3, z + 1.2]} size={[0.6, colH + 0.4, 14]} material={mat.ochre} />
      <Columns positions={[...front, ...side]} radius={0.24} height={colH} material={mat.plaster} />
      <Block at={[x, g + 0.3 + colH, z - 4.9]} size={[17.6, 0.5, 3.4]} material={mat.plaster} />
      <Block at={[x - 9.3, g + 0.3 + colH, z + 1.2]} size={[3.2, 0.5, 14]} material={mat.plaster} />
      <Block at={[x, g + 0.8 + colH, z - 4.9]} size={[17.6, 0.3, 3.4]} material={mat.roof} />
      <Block at={[x - 9.3, g + 0.8 + colH, z + 1.2]} size={[3.2, 0.3, 14]} material={mat.roof} />
      {/* Statue base in the middle of the square */}
      <Block at={[x + 1, g + 0.3, z + 2]} size={[1.4, 1.4, 1.4]} material={mat.stone} />
      <Drum at={[x + 1, g + 1.7, z + 2]} radius={0.3} height={1.6} material={mat.bronze} segments={10} />
      {/* Cloth banners hanging between the front columns */}
      {Array.from({ length: bannerCount }, (_, i) => {
        const k = bannerCount === 4 ? [1, 3, 5, 7][i] : [2, 6][i];
        const bx = x - 8 + k * 2 + 1;
        return <Cloth key={i} position={[bx, g + 0.3 + colH - 0.05, z - 3.5]} width={1.1} height={2.1} color={bannerColor} mode="hanging" />;
      })}
    </Landmark>
  );
}

/* Market quarter -------------------------------------------------------------- */

function Market() {
  const mat = materials();
  const { status } = useCityScene().state.markt;
  const [x, z] = buildingById.markt.at;
  const g = heightAt(x, z);
  const stalls = useMemo(() => {
    const out: [number, number][] = [];
    for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) out.push([x - 4.5 + col * 4.5, z - 3.6 + row * 3.6]);
    return out;
  }, [x, z]);
  const colored = status.active ? Math.min(status.count ?? 1, stalls.length) : 0;
  // Spread the coloured awnings through the market instead of filling one row
  const order = [4, 0, 8, 2, 6, 1, 7, 3, 5];
  return (
    <Landmark id="markt">
      <Block at={[x, g - 0.6, z]} size={[15, 0.85, 12]} material={mat.paving} outline={false} />
      {stalls.map(([sx, sz], i) => {
        const color = order.indexOf(i) < colored ? status.color : LINEN;
        return (
          <group key={i}>
            <Block at={[sx, g + 0.25, sz]} size={[2.6, 0.9, 1.4]} material={mat.wood} />
            <Columns
              positions={[[sx - 1.3, g + 0.25, sz - 0.7], [sx + 1.3, g + 0.25, sz - 0.7], [sx - 1.3, g + 0.25, sz + 0.7], [sx + 1.3, g + 0.25, sz + 0.7]]}
              radius={0.06}
              height={2.1}
              material={mat.darkWood}
            />
            <mesh position={[sx, g + 2.45, sz]} rotation={[-0.25, 0, 0]} castShadow receiveShadow>
              <boxGeometry args={[3, 0.06, 2]} />
              <meshStandardMaterial color={color} roughness={0.9} />
            </mesh>
            <Block at={[sx + 0.6, g + 1.15, sz + 0.2]} size={[0.6, 0.4, 0.5]} material={mat.ochre} outline={false} />
          </group>
        );
      })}
    </Landmark>
  );
}

/* Shrine in the gardens of Megara ------------------------------------------- */

function Megara() {
  const mat = materials();
  const { status } = useCityScene().state.megara;
  const [x, z] = buildingById.megara.at;
  const g = heightAt(x, z);
  const front = useMemo(() => colonnade([x - 1.8, z + 2.2], [x + 1.8, z + 2.2], g + 1, 4), [x, z, g]);
  return (
    <Landmark id="megara">
      <Block at={[x, g - 0.4, z]} size={[6, 1.4, 7]} material={mat.stone} />
      <Block at={[x, g + 1, z - 1]} size={[4.2, 2.6, 4]} material={mat.plaster} />
      <Columns positions={front} radius={0.2} height={2.6} material={mat.plaster} />
      <Block at={[x, g + 3.6, z]} size={[5, 0.45, 5.6]} material={mat.ochre} />
      <Block at={[x, g + 4.05, z]} size={[4.4, 0.35, 5]} material={mat.plaster} />
      {/* Tripod fire bowl in front of the shrine */}
      <Columns
        positions={[[x - 0.35, g, z + 4.6], [x + 0.35, g, z + 4.6], [x, g, z + 5.2]]}
        radius={0.05}
        height={1.2}
        material={mat.bronze}
      />
      <Drum at={[x, g + 1.15, z + 4.8]} radius={0.35} height={0.3} material={mat.bronze} segments={14} top={0.6} />
      <Flame position={[x, g + 1.4, z + 4.8]} color={status.color} size={0.7} lit={status.active} />
    </Landmark>
  );
}

/* Courtyard house in the Hannibal quarter ------------------------------------ */

function HannibalQuarter() {
  const mat = materials();
  const { status } = useCityScene().state.hannibal;
  const [x, z] = buildingById.hannibal.at;
  const g = Math.max(heightAt(x - 5, z - 5), heightAt(x + 5, z - 5), heightAt(x, z));
  const base = Math.min(heightAt(x - 5, z + 5), heightAt(x + 5, z + 5)) - 1;
  // Windows on the two faces towards the viewer; one lights up per lamp that is on
  const windows = useMemo(() => {
    const out: { at: [number, number, number]; size: [number, number, number] }[] = [];
    for (const dx of [-3.4, -1.2, 1.2, 3.4]) out.push({ at: [x + dx, g + 1.5, z + 5.02], size: [0.8, 1.1, 0.12] });
    for (const dz of [-3, 0, 3]) out.push({ at: [x + 5.02, g + 1.5, z + dz], size: [0.12, 1.1, 0.8] });
    for (const dx of [-3.4, -1.6]) out.push({ at: [x + dx, g + 4.7, z - 1.98], size: [0.8, 1, 0.12] });
    return out;
  }, [x, z, g]);
  // Spread the lit windows over the house instead of filling one row
  const order = [1, 5, 7, 3, 0, 6, 2, 8, 4];
  const lit = status.active ? Math.min(status.count ?? windows.length, windows.length) : 0;
  return (
    <Landmark id="hannibal">
      <Block at={[x, base, z]} size={[11, g - base + 0.3, 11]} material={mat.stone} />
      {/* Four wings around a courtyard */}
      <Block at={[x, g + 0.3, z + 3.5]} size={[10, 3, 3]} material={mat.plaster} />
      <Block at={[x, g + 0.3, z - 3.5]} size={[10, 3.4, 3]} material={mat.plaster} />
      <Block at={[x - 3.5, g + 0.3, z]} size={[3, 3, 4]} material={mat.ochre} />
      <Block at={[x + 3.5, g + 0.3, z]} size={[3, 3, 10]} material={mat.plaster} />
      {/* Upper floor and roof terrace */}
      <Block at={[x - 2.5, g + 3.7, z - 3.5]} size={[5, 2.6, 3]} material={mat.ochre} />
      <Block at={[x - 2.5, g + 6.3, z - 3.5]} size={[5.4, 0.3, 3.4]} material={mat.roof} />
      <Block at={[x + 3.5, g + 3.3, z + 3.5]} size={[3.3, 0.25, 3.3]} material={mat.roof} />
      {windows.map((w, i) => {
        const on = order.indexOf(i) < lit;
        return on ? (
          <mesh key={i} position={w.at}>
            <boxGeometry args={w.size} />
            <meshStandardMaterial color={status.color} emissive={status.color} emissiveIntensity={1.8} />
          </mesh>
        ) : (
          <Block key={i} at={[w.at[0], w.at[1] - w.size[1] / 2, w.at[2]]} size={w.size} material={mat.shadow} outline={false} />
        );
      })}
    </Landmark>
  );
}

/* Construction site with treadwheel crane ------------------------------------ */

function NewQuarter() {
  const mat = materials();
  const { status } = useCityScene().state.neubau;
  const [x, z] = buildingById.neubau.at;
  const g = heightAt(x, z);
  const scaffold = useMemo(() => {
    const out: [number, number, number][] = [];
    for (let i = 0; i < 4; i++) out.push([x - 4 + i * 2, g, z - 2.6], [x - 4 + i * 2, g, z + 2.6]);
    return out;
  }, [x, z, g]);
  return (
    <Landmark id="neubau">
      {/* Unfinished building */}
      <Block at={[x - 1, g - 0.4, z]} size={[7, 2.6, 4.6]} material={mat.plaster} />
      <Block at={[x - 3.2, g + 2.2, z]} size={[2.6, 1.6, 4.6]} material={mat.stone} />
      <Columns positions={scaffold} radius={0.06} height={4.6} material={mat.wood} />
      <Block at={[x - 1, g + 2.3, z - 2.6]} size={[6.4, 0.1, 0.5]} material={mat.wood} />
      <Block at={[x - 1, g + 2.3, z + 2.6]} size={[6.4, 0.1, 0.5]} material={mat.wood} />
      {/* Stacked blocks */}
      <Block at={[x + 4.4, g, z + 2.2]} size={[1.6, 0.7, 1]} material={mat.stone} />
      <Block at={[x + 4.6, g + 0.7, z + 2.2]} size={[1, 0.6, 1]} material={mat.stone} />
      {/* Treadwheel crane: A-frame mast leaning over the site */}
      <group position={[x + 4, g, z - 1]} rotation={[0, 0, 0.32]}>
        <Block at={[-0.5, 0, 0]} size={[0.18, 8, 0.18]} material={mat.darkWood} />
        <Block at={[0.5, 0, 0]} size={[0.18, 8, 0.18]} material={mat.darkWood} />
        <Block at={[0, 7.8, 0]} size={[1.3, 0.2, 0.2]} material={mat.darkWood} />
      </group>
      <mesh position={[x + 4.6, g + 1.4, z - 1]} rotation={[0, Math.PI / 2, 0]} castShadow>
        <torusGeometry args={[1.3, 0.12, 6, 20]} />
        <primitive object={mat.wood} attach="material" />
      </mesh>
      <Cloth position={[x + 1.5, g + 7.6, z - 1]} rotationY={Math.PI} width={1.8} height={0.7} color={status.color} mode="flag" pennant />
    </Landmark>
  );
}

export function Landmarks() {
  return (
    <>
      <Byrsa />
      <TradeHarbour />
      <Admiralty />
      <Agora />
      <Market />
      <Megara />
      <HannibalQuarter />
      <NewQuarter />
    </>
  );
}
