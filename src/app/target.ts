/* Leads from a search hit to its entry: the page of the module opens it. */
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { moduleById } from "@/app/modules";
import type { Hit, HitKind } from "@/app/search";
import type { SaveState } from "@/data/document";

const MODULE = { event: "kalender", birthday: "kalender", purchase: "finanzen", recurring: "finanzen", wish: "wuensche" } as const satisfies Record<HitKind, string>;

export const pathOf = (hit: Hit) => moduleById[MODULE[hit.kind]].path;

/** Calls `open` once for each hit that was picked, as soon as the data is there. */
export function useTarget(state: SaveState, open: (hit: Hit) => void) {
  const { key, state: passed } = useLocation();
  const hit = (passed as { hit?: Hit } | null)?.hit;
  const loaded = state !== "laden" && state !== "ungeladen";
  useEffect(() => {
    if (hit && loaded) open(hit);
    // Only a new pick opens an entry again, not a change of the data
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, loaded]);
}
