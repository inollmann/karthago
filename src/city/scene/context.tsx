/*
 * Shared state between the React page and the three.js scene:
 * which building is highlighted, how to activate one, and each building's
 * assigned module and status.
 */
import { createContext, useContext } from "react";
import type { ModuleDef } from "@/app/modules";
import type { BuildingId } from "@/city/buildings";
import type { ModuleStatus } from "@/city/status";

export type BuildingState = { module: ModuleDef | null; status: ModuleStatus };

export type CitySceneCtx = {
  highlighted: BuildingId | null;
  setHovered: (id: BuildingId | null) => void;
  activate: (id: BuildingId) => void;
  state: Record<BuildingId, BuildingState>;
  /** Low-power mode: static camera, render on demand */
  compact: boolean;
  dusk: boolean;
};

export const CitySceneContext = createContext<CitySceneCtx | null>(null);

export function useCityScene() {
  const ctx = useContext(CitySceneContext);
  if (!ctx) throw new Error("useCityScene must be used inside the city scene");
  return ctx;
}

/** True while the surrounding landmark is hovered/selected. */
export const HighlightContext = createContext(false);
