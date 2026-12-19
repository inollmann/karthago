/*
 * Paints the ground as one map seen from above: soil, beaches, streets,
 * plots, fields with furrows and country roads. Terrain vertices are too far
 * apart to carry this detail as vertex colours.
 */
import * as THREE from "three";
import { countryside, roads, type Crop } from "@/city/scene/countryside";
import { alleys, ringStreets } from "@/city/scene/streets";
import { GATES, WALL, contourPoint, hillDistance, inMegara, insideWalls, landness, plots, relief, smoothstep } from "@/city/scene/terrain";
import { groundTexture, rng } from "@/city/scene/textures";

/** The map covers -EXTENT..EXTENT on both axes. */
export const EXTENT = 330;

const rgb = (hex: string) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);
const EARTH = rgb("#d9b586");
const SLOPE = rgb("#d2a06c");
const SAND = rgb("#e8d0a2");
const GRASS = rgb("#b7b076");
const MEADOW = rgb("#98a264");
const SCRUB = rgb("#858c5a");

const CROPS: Record<Crop, { soil: string[]; furrow: string; gap: number }> = {
  wheat: { soil: ["#dcc06c", "#d3b25c", "#e0c87c"], furrow: "rgba(140,100,30,.28)", gap: 0.9 },
  stubble: { soil: ["#dccb98", "#d6c08a"], furrow: "rgba(150,115,60,.22)", gap: 1.3 },
  fallow: { soil: ["#b88b5e", "#a97c52", "#c0966a"], furrow: "rgba(90,55,25,.32)", gap: 1 },
  barley: { soil: ["#a9b062", "#b3b86c"], furrow: "rgba(90,100,40,.25)", gap: 0.9 },
  pasture: { soil: ["#a3ac68", "#adb274"], furrow: "", gap: 0 },
  vines: { soil: ["#c6a676", "#bf9c6c"], furrow: "", gap: 0 },
  olives: { soil: ["#c3b07c", "#b9aa74"], furrow: "", gap: 0 },
  garden: { soil: ["#879c58", "#7d9452"], furrow: "rgba(190,160,100,.5)", gap: 2.2 },
  farm: { soil: ["#d3b88a"], furrow: "", gap: 0 },
};

function soil(): HTMLCanvasElement {
  const S = EXTENT * 2;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(S, S);
  const k = new THREE.Color();
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const x = i - EXTENT + 0.5;
      const z = j - EXTENT + 0.5;
      const shore = landness(x, z);
      if (shore < -3) continue;
      if (x > WALL.west && z > WALL.north) k.copy(EARTH).lerp(SLOPE, 1 - smoothstep(12, 40, hillDistance(x, z)));
      else {
        const far = Math.hypot(x + 12, z + 5);
        k.copy(GRASS).lerp(MEADOW, smoothstep(-0.4, 0.6, relief(x * 2.2, z * 2.2)));
        k.lerp(SCRUB, smoothstep(150, 240, far) * smoothstep(-0.6, 0.4, relief(x * 3 + 9, z * 3)));
      }
      k.lerp(SAND, 1 - smoothstep(2, 8, shore));
      img.data.set([k.r * 255, k.g * 255, k.b * 255, 255], (j * S + i) * 4);
    }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function paintGround(size: number): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const r = rng(77);
  ctx.drawImage(soil(), 0, 0, size, size);
  // From here on, draw in scene units
  const k = size / (EXTENT * 2);
  ctx.setTransform(k, 0, 0, k, size / 2, size / 2);
  ctx.lineCap = ctx.lineJoin = "round";
  const path = (pts: [number, number][], close = false) => {
    ctx.beginPath();
    pts.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
    if (close) ctx.closePath();
  };

  for (const f of countryside()) {
    const { soil, furrow, gap } = CROPS[f.crop];
    // The rim reads as a grassy baulk or ditch between the fields
    path(f.poly, true);
    // Megara's gardens were crossed by ditches full of water
    const ditch = f.crop === "garden" && inMegara(...f.center);
    ctx.strokeStyle = ditch ? "#5f8f98" : "rgba(96,104,56,.55)";
    ctx.lineWidth = ditch ? 0.9 : 0.7;
    ctx.stroke();
    ctx.fillStyle = soil[Math.floor(r() * soil.length)];
    ctx.fill();
    if (!gap) continue;
    ctx.strokeStyle = furrow;
    ctx.lineWidth = gap * 0.4;
    for (let v = -0.5 + gap / f.width / 2; v < 0.5; v += gap / f.width) {
      path([-0.46, -0.2, 0.1, 0.46].map((u) => f.at(u, v * 0.94)));
      ctx.stroke();
    }
  }

  for (const [extra, color] of [[1.2, "rgba(120,112,66,.45)"], [0, "#dcc295"]] as const)
    for (const road of roads) {
      path(road.points);
      ctx.strokeStyle = color;
      ctx.lineWidth = road.width + extra;
      ctx.stroke();
    }
  // Wheel ruts
  for (const road of roads.filter((q) => q.width > 2)) {
    path(road.points);
    ctx.strokeStyle = "rgba(150,115,70,.35)";
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  // Streets of the city: trodden, paler earth between the rows
  ctx.save();
  ctx.strokeStyle = "#ead2a6";
  const inCity = (p: [number, number]) => insideWalls(...p);
  const street = (pts: [number, number][], width: number) => {
    ctx.lineWidth = width;
    for (let i = 1; i < pts.length; i++)
      if (inCity(pts[i - 1]) && inCity(pts[i])) {
        path([pts[i - 1], pts[i]]);
        ctx.stroke();
      }
  };
  for (const rho of ringStreets) street(Array.from({ length: 241 }, (_, i) => contourPoint(rho, (i / 240) * Math.PI * 2)), 1.5);
  for (const a of alleys) street(Array.from({ length: 60 }, (_, i) => contourPoint(a.from + i * 2, a.angle)), 1.4);
  for (const z of GATES.west) street([[WALL.west + 3, z], [WALL.west + 8, z], [WALL.west + 14, z]], 2.4);
  ctx.restore();
  ctx.fillStyle = "#e6cda2";
  for (const p of plots) ctx.fillRect(p.x - p.hw, p.z - p.hd, p.hw * 2, p.hd * 2);

  // Grain over everything
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = ctx.createPattern(groundTexture().image as HTMLCanvasElement, "repeat")!;
  ctx.fillRect(0, 0, size, size);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
