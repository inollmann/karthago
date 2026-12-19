/*
 * What the optimiser must treat with care. Everything comes from the private
 * folder home/: home.json names the objects that light up or move, and the
 * optional optimize.json adds more patterns:
 *
 *   { "keep": ["objects another dashboard addresses by name"],
 *     "detail": ["thin objects that must not be simplified"],
 *     "glass": ["materials that keep their own opacity"] }
 */
import { existsSync, readFileSync } from "node:fs";

const read = (name) => {
  const url = new URL(`../../home/${name}`, import.meta.url);
  return existsSync(url) ? JSON.parse(readFileSync(url, "utf8")) : null;
};
const home = read("home.json");
if (!home) throw new Error("home/home.json is missing, see docs/flat.md");
const extra = read("optimize.json") ?? {};
const any = (patterns) => new RegExp(patterns.filter(Boolean).map((p) => `(?:${p})`).join("|") || "(?!)");

export const SCALE = home.model?.scale ?? 1;
export const ROOMS = home.rooms.flatMap((r) => r.area.map((rect, i) => ({ id: `${r.id}-${i}`, rect })));
export const KEEP = any([...(home.lights ?? []).map((l) => l.glow), ...(home.openings ?? []).map((o) => o.parts), home.model?.hide, ...(extra.keep ?? [])]);
export const DETAIL = any(extra.detail ?? []);
export const GLASS = any(extra.glass ?? []);
