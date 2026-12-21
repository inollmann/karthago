/*
 * Rooms and devices of the home, with every default filled in.
 *
 * The data comes from home.json (see home.ts). Ids are Home Assistant entity
 * ids, so a live client can replace the demo client without touching this
 * file. Coordinates are in metres (+x right, +z towards the viewer, +y up).
 */
import { home, type HomeFile, type Rect, type RoomId, type V3 } from "@/flat/home";

export type { Rect, RoomId, V3 };

type Item<K extends keyof HomeFile> = NonNullable<HomeFile[K]> extends (infer T)[] ? T : never;

/** Smallest rectangle around all of them */
export const boundsOf = (rects: Rect[]): Rect => [
  Math.min(...rects.map((r) => r[0])),
  Math.min(...rects.map((r) => r[1])),
  Math.max(...rects.map((r) => r[2])),
  Math.max(...rects.map((r) => r[3])),
];

export const homeName = home.name;

export const rooms = home.rooms.map((r) => {
  const bounds = boundsOf(r.area);
  // The centre of the bounds can lie outside an angled room, the largest rectangle cannot
  const [x0, z0, x1, z1] = [...r.area].sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]))[0];
  const labelAt: V3 = r.labelAt ?? [(x0 + x1) / 2, 0.6, (z0 + z1) / 2];
  const s = r.sensors ?? {};
  const ids = (v?: string | string[]) => (v === undefined ? [] : [v].flat());
  const sensors = { temperature: ids(s.temperature), humidity: ids(s.humidity), co2: ids(s.co2), presence: s.presence };
  return { ...r, level: r.level ?? 0, bounds, labelAt, sensors };
});
export type RoomDef = (typeof rooms)[number];
/** Average of the sensors that report a value, undefined without one */
export function sensorValue(values: Record<string, number>, ids: string[]) {
  const known = ids.map((id) => values[id]).filter((v) => v !== undefined && Number.isFinite(v));
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : undefined;
}

export const roomById: Record<RoomId, RoomDef> = Object.fromEntries(rooms.map((r) => [r.id, r]));

export const lights = (home.lights ?? []).map((l) => ({
  ...l,
  // Colour and white tone imply a lamp that can be dimmed
  dim: l.dim ?? !!(l.color || l.kelvin),
  color: l.color ?? false,
  sources: l.sources ?? [l.at],
  power: l.power ?? 2,
  halo: l.halo ?? true,
  glow: l.glow ? new RegExp(l.glow) : null,
}));
export type LightDef = (typeof lights)[number];
export const lightById: Record<string, LightDef> = Object.fromEntries(lights.map((l) => [l.id, l]));

const deg = Math.PI / 180;

/** Finds the wall an opening sits in: its direction and the side of the room. */
export function wallAt(roomId: RoomId, [x, , z]: V3) {
  let best = { along: "x" as "x" | "z", inward: 1, dist: Infinity };
  for (const [x0, z0, x1, z1] of roomById[roomId].area) {
    const offX = Math.max(x0 - x, 0, x - x1);
    const offZ = Math.max(z0 - z, 0, z - z1);
    for (const [along, inward, dist] of [
      ["z", 1, Math.abs(x - x0) + offZ],
      ["z", -1, Math.abs(x - x1) + offZ],
      ["x", 1, Math.abs(z - z0) + offX],
      ["x", -1, Math.abs(z - z1) + offX],
    ] as const)
      if (dist < best.dist) best = { along, inward, dist };
  }
  return best;
}

export const openings = (home.openings ?? []).map((o) => {
  const window = o.kind === "window";
  const { along, inward } = wallAt(o.room, o.at);
  const width = o.width ?? (window ? 1.2 : 0.9);
  const bottom = o.bottom ?? (window ? 0.9 : 0);
  const top = o.top ?? (window ? 2.2 : 2.05);
  const [x, , z] = o.at;
  // Windows tilt around their bottom edge, doors swing around one side; both into the room
  const turn = along === "x" ? inward : -inward;
  const hinge: { at: V3; axis: "x" | "y" | "z"; angle: number } =
    o.hinge ??
    (window
      ? { at: [x, bottom, z], axis: along, angle: 10 * turn }
      : { at: along === "x" ? [x - width / 2, 0, z] : [x, 0, z - width / 2], axis: "y", angle: -75 * turn });
  return { ...o, window, along, width, bottom, top, parts: o.parts ? new RegExp(o.parts) : null, hinge: { ...hinge, angle: hinge.angle * deg } };
});
export type OpeningDef = (typeof openings)[number];

export type DeviceDef = Item<"devices">;
export const devices: DeviceDef[] = home.devices ?? [];

export type SceneDef = Item<"scenes">;
export const scenes: SceneDef[] = home.scenes ?? [];

/*
 * The 3D view shows one storey, the lowest. Rooms on other storeys are
 * controlled in the panel.
 */
const level = Math.min(...rooms.map((r) => r.level));
export const shownRooms = rooms.filter((r) => r.level === level);
export const isShown = (room: RoomId) => roomById[room].level === level;
export const shownLights = lights.filter((l) => isShown(l.room));
export const shownOpenings = openings.filter((o) => isShown(o.room));

/** Outline of the shown storey including its outer walls */
const OUTER_WALL = 0.3;
const inner = boundsOf(shownRooms.flatMap((r) => r.area));
export const outline: Rect = [inner[0] - OUTER_WALL, inner[1] - OUTER_WALL, inner[2] + OUTER_WALL, inner[3] + OUTER_WALL];
/** Homes that are wider than deep are viewed from the front, others from the right */
export const isWide = outline[2] - outline[0] >= outline[3] - outline[1];
