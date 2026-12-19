/*
 * Shared materials. Created lazily (textures need the DOM) and reused by
 * every mesh so the scene stays at a handful of material/shader programs.
 */
import * as THREE from "three";
import { pavingTexture, plasterTexture, stoneTexture } from "@/city/scene/textures";

let cache: ReturnType<typeof make> | null = null;

function make() {
  const plaster = plasterTexture();
  const stone = stoneTexture().clone();
  stone.repeat.set(2, 2);
  const paving = pavingTexture();
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...p });
  return {
    /** Whitewashed lime plaster (temples, public buildings) */
    plaster: std({ map: plaster, color: "#f4efe4" }),
    /** Warm ochre plaster */
    ochre: std({ map: plaster, color: "#e3c99c" }),
    /** Houses: instance colours multiply this */
    house: std({ map: plaster, color: "#ffffff" }),
    stone: std({ map: stone, color: "#e2d3b4" }),
    darkStone: std({ map: stone, color: "#b8a88a" }),
    paving: std({ map: paving, color: "#e8dcc2" }),
    wood: std({ color: "#7a5a3c", roughness: 0.8 }),
    darkWood: std({ color: "#4f3a28", roughness: 0.8 }),
    roof: std({ map: plaster, color: "#b9764f" }),
    bronze: std({ color: "#6d5a3a", roughness: 0.45, metalness: 0.7 }),
    linen: std({ color: "#e9e1cf", side: THREE.DoubleSide, roughness: 0.95 }),
    foliage: std({ color: "#6f7f45", roughness: 0.95 }),
    /** Hedges, vines, haystacks: coloured per instance */
    growth: std({ roughness: 1 }),
    cypress: std({ color: "#3d5431", roughness: 0.95 }),
    trunk: std({ color: "#6b5640", roughness: 0.95 }),
    /** Dark recess for doors and windows */
    shadow: std({ color: "#2b241d", roughness: 1 }),
  };
}

export function materials() {
  return (cache ??= make());
}
