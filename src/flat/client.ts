/*
 * The only door between the UI and the devices.
 *
 * The UI reads a snapshot and sends commands; it never talks to Home
 * Assistant itself. The client asks the Karthago server for the states
 * (server/ha.mjs), which holds the Home Assistant token and only accepts this
 * list of commands. A command shows at once and is rolled back when the server
 * reports a failure. Without a connection on the server, DemoClient keeps an
 * invented state in memory.
 */
import { useSyncExternalStore } from "react";
import { devices, lights, openings, rooms, scenes, type RoomId } from "@/flat/devices";
import { home } from "@/flat/home";
import { fromEntities, type Entity, type LiveDefs } from "@/flat/live";

export type LightState = {
  on: boolean;
  /** 1..100, kept while off */
  brightness: number;
  /** White temperature; ignored while `color` is set */
  kelvin?: number;
  /** Hex colour, null in white mode */
  color?: string | null;
};

export type VacuumState = "docked" | "cleaning" | "returning";

export type HeatingState = { on: boolean; target: number };

export type FlatState = {
  lights: Record<string, LightState>;
  /** Openings: true = open */
  open: Record<string, boolean>;
  sensors: Record<string, number>;
  presence: Record<string, boolean>;
  heating: Record<string, HeatingState>;
  vacuums: Record<string, { state: VacuumState; battery: number }>;
  switches: Record<string, boolean>;
  /** Remaining minutes, null = not running */
  washers: Record<string, number | null>;
};

export type Command =
  | { type: "light"; id: string; set: Partial<LightState> }
  | { type: "lights-off"; room?: RoomId }
  | { type: "scene"; id: string }
  | { type: "heating"; id: string; set: Partial<HeatingState> }
  | { type: "vacuum"; id: string; action: "start" | "dock" }
  | { type: "switch"; id: string; on: boolean };

export interface FlatClient {
  readonly mode: "demo" | "live";
  snapshot(): FlatState;
  subscribe(listener: () => void): () => void;
  send(command: Command): void;
}

function demoState(): FlatState {
  const demo = home.demo ?? {};
  const on = new Set(demo.on);
  const open = new Set(demo.open);
  const each = <T>(type: string, value: (id: string) => T) => Object.fromEntries(devices.filter((d) => d.type === type).map((d) => [d.id, value(d.id)]));
  return {
    lights: Object.fromEntries(
      lights.map((l) => [l.id, { on: on.has(l.id), brightness: l.dim ? 70 : 100, kelvin: l.kelvin ? Math.max(2700, l.kelvin[0]) : undefined, color: null }]),
    ),
    open: Object.fromEntries(openings.map((o) => [o.id, open.has(o.id)])),
    sensors: {
      ...Object.fromEntries(
        rooms.flatMap(({ sensors: s }) => [[s.temperature, 21], [s.humidity, 50], [s.co2, 700]] as const).filter(([id]) => id !== undefined),
      ),
      ...demo.sensors,
    },
    presence: Object.fromEntries((demo.presence ?? []).map((id) => [id, true])),
    heating: each("heating", () => ({ on: true, target: 21 })),
    vacuums: each("vacuum", () => ({ state: "docked" as const, battery: 100 })),
    switches: each("switch", (id) => on.has(id)),
    washers: each("washer", () => 38),
  };
}

/** What the demo applies for a scene */
function sceneLights(id: string): Record<string, Partial<LightState>> {
  const scene = scenes.find((s) => s.id === id);
  if (!scene) return {};
  if (!scene.lights)
    return Object.fromEntries(
      lights.filter((l) => l.color && (!scene.room || l.room === scene.room)).map((l) => [l.id, { on: true, brightness: 80, color: scene.color }]),
    );
  // A white tone switches the colour off
  return Object.fromEntries(Object.entries(scene.lights).map(([light, set]) => [light, set.kelvin ? { color: null, ...set } : set]));
}

const withVacuum = (s: FlatState, id: string, state: VacuumState): FlatState => ({ ...s, vacuums: { ...s.vacuums, [id]: { ...s.vacuums[id], state } } });

function reduce(s: FlatState, c: Command): FlatState {
  const patch = (changes: Record<string, Partial<LightState>>) => {
    const next = { ...s.lights };
    for (const [id, set] of Object.entries(changes)) if (next[id]) next[id] = { ...next[id], ...set };
    return { ...s, lights: next };
  };
  switch (c.type) {
    case "light":
      return patch({ [c.id]: c.set });
    case "lights-off":
      return patch(Object.fromEntries(lights.filter((l) => !c.room || l.room === c.room).map((l) => [l.id, { on: false }])));
    case "scene":
      return patch(sceneLights(c.id));
    case "heating":
      return { ...s, heating: { ...s.heating, [c.id]: { ...s.heating[c.id], ...c.set } } };
    case "vacuum":
      return withVacuum(s, c.id, c.action === "start" ? "cleaning" : "returning");
    case "switch":
      return { ...s, switches: { ...s.switches, [c.id]: c.on } };
  }
}

class DemoClient implements FlatClient {
  readonly mode = "demo";
  private state = demoState();
  private listeners = new Set<() => void>();
  private docking: Record<string, number> = {};

  snapshot = () => this.state;
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
  send = (c: Command) => {
    this.set(reduce(this.state, c));
    if (c.type !== "vacuum") return;
    window.clearTimeout(this.docking[c.id]);
    if (c.action === "dock") this.docking[c.id] = window.setTimeout(() => this.set(withVacuum(this.state, c.id, "docked")), 4000);
  };
  private set(next: FlatState) {
    this.state = next;
    this.listeners.forEach((l) => l());
  }
}

const liveDefs: LiveDefs = {
  lights,
  openings,
  devices,
  sensors: rooms.flatMap((r) => [r.sensors.temperature, r.sensors.humidity, r.sensors.co2]).filter((id): id is string => !!id),
  presence: rooms.flatMap((r) => (r.sensors.presence ? [r.sensors.presence] : [])),
};

/** How long a sent command overlays the states, until Home Assistant has reported back */
const SETTLE = 1500;

/** Shows the demo until the server delivers states from Home Assistant */
class Client implements FlatClient {
  mode: "demo" | "live" = "demo";
  private demo = new DemoClient();
  private raw: Record<string, Entity> = {};
  private pending: { command: Command }[] = [];
  private live: FlatState | null = null;
  private listeners = new Set<() => void>();

  constructor() {
    if (typeof EventSource === "undefined") return;
    const events = new EventSource(`${import.meta.env.BASE_URL}api/ha/events`);
    events.addEventListener("states", (e) => {
      this.raw = JSON.parse(e.data);
      this.mode = "live";
      this.update();
    });
    events.addEventListener("state", (e) => {
      const { id, state } = JSON.parse(e.data);
      this.raw = { ...this.raw, [id]: state };
      this.update();
    });
    // No bridge on the server (404): stay with the demo
    events.onerror = () => {
      if (this.mode === "demo" && events.readyState === EventSource.CLOSED) events.close();
    };
    this.demo.subscribe(() => this.mode === "demo" && this.notify());
  }

  snapshot = () => (this.mode === "live" && this.live ? this.live : this.demo.snapshot());
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
  send = (command: Command) => {
    if (this.mode === "demo") return this.demo.send(command);
    const entry = { command };
    this.pending.push(entry);
    this.update();
    const done = () => {
      this.pending = this.pending.filter((p) => p !== entry);
      this.update();
    };
    fetch(`${import.meta.env.BASE_URL}api/ha/command`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(command),
    })
      .then((res) => (res.ok ? window.setTimeout(done, SETTLE) : done()))
      .catch(done);
  };
  private update() {
    this.live = this.pending.reduce((s, p) => reduce(s, p.command), fromEntities(this.raw, liveDefs) as FlatState);
    this.notify();
  }
  private notify() {
    this.listeners.forEach((l) => l());
  }
}

export const flatClient: FlatClient = new Client();

export const useFlatState = () => useSyncExternalStore(flatClient.subscribe, flatClient.snapshot);

export const litLights = (s: FlatState, room?: RoomId) => lights.filter((l) => (!room || l.room === room) && s.lights[l.id]?.on);
export const openOpenings = (s: FlatState, room?: RoomId) => openings.filter((o) => (!room || o.room === room) && s.open[o.id]);
/** Open windows. Interior doors are not worth a warning. */
export const openWindows = (s: FlatState) => openOpenings(s).filter((o) => o.window);

