/*
 * Building ↔ module assignments, persisted in localStorage until the backend
 * exists. A module lives in at most one building: assigning a module that
 * already has a building swaps the two buildings' modules.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { isModuleId, type ModuleId } from "@/app/modules";
import { buildings, DEFAULT_ASSIGNMENTS, type BuildingId, type CityAssignments } from "@/city/buildings";

const STORAGE_KEY = "karthago-city-assignments";

type Ctx = {
  assignments: CityAssignments;
  assign: (building: BuildingId, module: ModuleId | null) => void;
  reset: () => void;
  buildingOf: (module: ModuleId) => BuildingId | null;
};

const CityAssignmentsContext = createContext<Ctx | null>(null);

function load(): CityAssignments {
  const result = { ...DEFAULT_ASSIGNMENTS };
  if (typeof window === "undefined") return result;
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    if (raw && typeof raw === "object") {
      for (const b of buildings) {
        const v = (raw as Record<string, unknown>)[b.id];
        if (v === null || isModuleId(v)) result[b.id] = v;
      }
    }
  } catch {
    /* corrupt storage: fall back to defaults */
  }
  return result;
}

export function CityAssignmentsProvider({ children }: { children: ReactNode }) {
  const [assignments, setAssignments] = useState<CityAssignments>(load);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(assignments));
  }, [assignments]);

  const assign = useCallback((building: BuildingId, module: ModuleId | null) => {
    setAssignments((prev) => {
      const next = { ...prev };
      if (module) {
        const holder = buildings.find((b) => prev[b.id] === module)?.id;
        if (holder && holder !== building) next[holder] = prev[building];
      }
      next[building] = module;
      return next;
    });
  }, []);

  const reset = useCallback(() => setAssignments({ ...DEFAULT_ASSIGNMENTS }), []);

  const value = useMemo<Ctx>(
    () => ({
      assignments,
      assign,
      reset,
      buildingOf: (m) => buildings.find((b) => assignments[b.id] === m)?.id ?? null,
    }),
    [assignments, assign, reset],
  );

  return <CityAssignmentsContext.Provider value={value}>{children}</CityAssignmentsContext.Provider>;
}

export function useCityAssignments() {
  const ctx = useContext(CityAssignmentsContext);
  if (!ctx) throw new Error("useCityAssignments must be used within CityAssignmentsProvider");
  return ctx;
}
