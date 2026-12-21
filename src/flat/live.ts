/*
 * Turns the states that the server passes on from Home Assistant into the state
 * of the flat view. Pure, without imports, so that `node --test` can run it.
 */

/** One entity as the server sends it, null when Home Assistant does not know it */
export type Entity = { state: string; attributes: Record<string, unknown> } | null | undefined;

type Light = { id: string; dim: boolean; kelvin?: number[] };
type Device = { id: string; type: string; battery?: string; remaining?: string };
export type LiveDefs = {
  lights: Light[];
  openings: { id: string }[];
  sensors: string[];
  presence: string[];
  devices: Device[];
};

const OFF = new Set(["off", "unavailable", "unknown", "standby", "idle"]);
/** Washer states that mean nothing is running */
const DONE = new Set([...OFF, "ready", "finished", "inactive", "end"]);
const num = (v: unknown) => (v === null || v === undefined || v === "" ? NaN : Number(v));
const hex = (rgb: unknown) =>
  Array.isArray(rgb) && rgb.length >= 3 ? "#" + rgb.slice(0, 3).map((c) => Math.round(Number(c)).toString(16).padStart(2, "0")).join("") : null;

/** Minutes left of a washer: the sensor gives minutes or the time it will be done */
export function minutesLeft(e: Entity, now: number): number | null {
  if (!e) return null;
  if (e.attributes.device_class === "timestamp") {
    const end = Date.parse(e.state);
    return Number.isFinite(end) && end > now ? Math.ceil((end - now) / 60_000) : null;
  }
  const m = num(e.state);
  return Number.isFinite(m) && m > 0 ? Math.round(m) : null;
}

export function fromEntities(raw: Record<string, Entity>, defs: LiveDefs, now = Date.now()) {
  const on = (id: string) => !!raw[id] && !OFF.has(raw[id]!.state);
  const each = <T>(type: string, value: (d: Device, e: Entity) => T) =>
    Object.fromEntries(defs.devices.filter((d) => d.type === type).map((d) => [d.id, value(d, raw[d.id])]));
  return {
    lights: Object.fromEntries(
      defs.lights.map((l) => {
        const a = raw[l.id]?.attributes ?? {};
        const level = num(a.brightness);
        const kelvin = num(a.color_temp_kelvin);
        const white = a.color_mode === "color_temp" || a.color_mode === "white" || a.color_mode === "brightness" || a.color_mode === "onoff";
        return [
          l.id,
          {
            on: raw[l.id]?.state === "on",
            brightness: Number.isFinite(level) ? Math.max(1, Math.round((level / 255) * 100)) : l.dim ? 70 : 100,
            kelvin: Number.isFinite(kelvin) ? kelvin : l.kelvin ? Math.max(2700, l.kelvin[0]) : undefined,
            color: white ? null : hex(a.rgb_color),
          },
        ];
      }),
    ),
    open: Object.fromEntries(defs.openings.map((o) => [o.id, raw[o.id]?.state === "on" || raw[o.id]?.state === "open"])),
    sensors: Object.fromEntries(
      [...defs.sensors, ...defs.devices.flatMap((d) => (d.battery ? [d.battery] : []))]
        .map((id) => [id, num(raw[id]?.state)] as const)
        .filter(([, v]) => Number.isFinite(v)),
    ),
    presence: Object.fromEntries(defs.presence.map((id) => [id, raw[id]?.state === "on"])),
    heating: each("heating", (_, e) => {
      const target = num(e?.attributes.temperature);
      return { on: !!e && e.state !== "off" && e.state !== "unavailable", target: Number.isFinite(target) ? target : 21 };
    }),
    vacuums: each("vacuum", (d, e) => {
      const state = e?.state === "cleaning" ? "cleaning" : e?.state === "returning" ? "returning" : "docked";
      const battery = num(d.battery ? raw[d.battery]?.state : e?.attributes.battery_level);
      return { state: state as "docked" | "cleaning" | "returning", battery: Number.isFinite(battery) ? battery : 100 };
    }),
    switches: each("switch", (d) => on(d.id)),
    washers: each("washer", (d, e) => (e && DONE.has(e.state.toLowerCase()) ? null : minutesLeft(d.remaining ? raw[d.remaining] : undefined, now))),
  };
}
