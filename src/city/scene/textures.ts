/*
 * Procedural textures, drawn once into canvases at runtime.
 * No image assets are shipped: everything is generated from a fixed seed, so
 * the scene looks identical on every load and works fully offline.
 */
import * as THREE from "three";

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(size: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return [c, c.getContext("2d")!] as const;
}

function speckle(ctx: CanvasRenderingContext2D, size: number, rand: () => number, n: number, maxR: number, alpha: number) {
  for (let i = 0; i < n; i++) {
    const v = rand() < 0.5 ? 0 : 255;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * rand()})`;
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 0.5 + rand() * maxR, 0, Math.PI * 2);
    ctx.fill();
  }
}

function finish(c: HTMLCanvasElement, repeat = 1, color = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const cache = new Map<string, THREE.Texture>();
function memo(key: string, make: () => THREE.Texture) {
  let t = cache.get(key);
  if (!t) cache.set(key, (t = make()));
  return t;
}

/** Lime plaster: near-white with soft blotches. Tinted by material/instance colour. */
export const plasterTexture = () =>
  memo("plaster", () => {
    const S = 256;
    const [c, ctx] = canvas(S);
    const r = rng(11);
    ctx.fillStyle = "#f2f2f2";
    ctx.fillRect(0, 0, S, S);
    speckle(ctx, S, r, 700, 14, 0.02);
    speckle(ctx, S, r, 2000, 1.2, 0.04);
    return finish(c);
  });

/** Ashlar masonry: staggered sandstone blocks with mortar joints. */
export const stoneTexture = () =>
  memo("stone", () => {
    const S = 256;
    const [c, ctx] = canvas(S);
    const r = rng(23);
    ctx.fillStyle = "#b9b2a4";
    ctx.fillRect(0, 0, S, S);
    const rows = 8;
    const h = S / rows;
    for (let y = 0; y < rows; y++) {
      const w = S / 4;
      const off = y % 2 ? w / 2 : 0;
      for (let x = -1; x < 5; x++) {
        const g = 225 + Math.floor(r() * 30);
        ctx.fillStyle = `rgb(${g},${g - 4},${g - 12})`;
        ctx.fillRect(x * w + off + 1.5, y * h + 1.5, w - 3, h - 3);
      }
    }
    speckle(ctx, S, r, 1800, 1.6, 0.1);
    return finish(c);
  });

/** Square paving slabs for plazas. */
export const pavingTexture = () =>
  memo("paving", () => {
    const S = 256;
    const [c, ctx] = canvas(S);
    const r = rng(37);
    ctx.fillStyle = "#a89f8e";
    ctx.fillRect(0, 0, S, S);
    const n = 6;
    const w = S / n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const g = 215 + Math.floor(r() * 32);
        ctx.fillStyle = `rgb(${g},${g - 6},${g - 16})`;
        ctx.fillRect(x * w + 1.5, y * w + 1.5, w - 3, w - 3);
      }
    speckle(ctx, S, r, 1200, 1.4, 0.1);
    return finish(c);
  });

/** Fine grain for the terrain (multiplied with vertex colours). */
export const groundTexture = () =>
  memo("ground", () => {
    const S = 256;
    const [c, ctx] = canvas(S);
    const r = rng(41);
    ctx.fillStyle = "#e6e6e6";
    ctx.fillRect(0, 0, S, S);
    speckle(ctx, S, r, 600, 10, 0.05);
    speckle(ctx, S, r, 5000, 1.2, 0.12);
    return finish(c, 60);
  });

/** Gentle ripple normal map for the sea, derived from a smooth height field. */
export const waterNormalTexture = () =>
  memo("water", () => {
    const S = 256;
    const r = rng(53);
    const waves = Array.from({ length: 14 }, () => ({
      kx: Math.round((r() - 0.5) * 16),
      ky: Math.round((r() - 0.5) * 16),
      p: r() * Math.PI * 2,
      a: 0.4 + r(),
    }));
    const height = (x: number, y: number) =>
      waves.reduce((s, w) => s + w.a * Math.sin(((w.kx * x + w.ky * y) / S) * Math.PI * 2 + w.p), 0);
    const [c, ctx] = canvas(S);
    const img = ctx.createImageData(S, S);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const dx = height(x + 1, y) - height(x - 1, y);
        const dy = height(x, y + 1) - height(x, y - 1);
        const nx = -dx * 0.6;
        const ny = -dy * 0.6;
        const l = Math.hypot(nx, ny, 1);
        const i = (y * S + x) * 4;
        img.data[i] = ((nx / l) * 0.5 + 0.5) * 255;
        img.data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
        img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
        img.data[i + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
    return finish(c, 150, false);
  });
