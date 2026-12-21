/*
 * The description of the user's own flat or house.
 *
 * It is private, so it never becomes part of the build: the app loads
 * home/home.json when it starts (from the git-ignored folder home/, see
 * vite.home.ts). Without that file the invented example is used.
 *
 * loadHome() must finish before any other module of src/flat is imported;
 * src/main.tsx takes care of this.
 */
import example from "../../examples/home/home.json";
import schema from "@/flat/home.schema.json";
import { validateHome } from "@/flat/validate";

export type V3 = [number, number, number];
/** [x0, z0, x1, z1] */
export type Rect = [number, number, number, number];
export type RoomId = string;

/* The shape of home.json. home.schema.json documents every field. */
export type HomeFile = {
  name: string;
  model?: { file: string; scale?: number; hide?: string };
  rooms: {
    id: RoomId;
    label: string;
    area: Rect[];
    level?: number;
    labelAt?: V3;
    floorColor?: string;
    /** Entity ids; several sensors of one kind are averaged */
    sensors?: { temperature?: string | string[]; humidity?: string | string[]; co2?: string | string[]; presence?: string };
  }[];
  lights?: {
    id: string;
    room: RoomId;
    label: string;
    dim?: boolean;
    color?: boolean;
    kelvin?: [number, number];
    at: V3;
    sources?: V3[];
    power?: number;
    halo?: boolean;
    glow?: string;
  }[];
  openings?: {
    id: string;
    kind: "window" | "door";
    room: RoomId;
    label: string;
    at: V3;
    width?: number;
    bottom?: number;
    top?: number;
    parts?: string;
    hinge?: { at: V3; axis: "x" | "y" | "z"; angle: number };
  }[];
  passages?: { room: RoomId; at: V3; width?: number; top?: number }[];
  furniture?: { area: Rect; height: number; from?: number; color?: string }[];
  devices?: {
    type: "heating" | "switch" | "vacuum" | "washer";
    id: string;
    label: string;
    room?: RoomId;
    icon?: "tv" | "moon" | "zap" | "plug";
    texts?: { on: string; off: string };
    battery?: string;
    remaining?: string;
  }[];
  scenes?: {
    id: string;
    label: string;
    room?: RoomId;
    color: string;
    lights?: Record<string, { on?: boolean; brightness?: number; kelvin?: number; color?: string }>;
  }[];
  demo?: { on?: string[]; open?: string[]; presence?: string[]; sensors?: Record<string, number> };
};

/** Where the web server offers the private folder home/ */
export const HOME_URL = `${import.meta.env.BASE_URL}home/`;

export let home = example as unknown as HomeFile;
/** German messages about an own home.json that cannot be used; the example stands in for it. */
export let homeErrors: string[] = [];

export async function loadHome() {
  let text: string;
  try {
    const res = await fetch(`${HOME_URL}home.json`, { cache: "no-cache" });
    // Servers with a fallback for single-page apps answer with index.html
    if (!res.ok || res.headers.get("content-type")?.includes("text/html")) return;
    text = await res.text();
  } catch {
    return;
  }
  let own: unknown;
  try {
    own = JSON.parse(text);
  } catch (e) {
    homeErrors = [`Die Datei ist kein gültiges JSON: ${(e as Error).message}`];
    return;
  }
  homeErrors = validateHome(own, schema);
  if (homeErrors.length === 0) home = own as HomeFile;
}
