/* Colour helpers for lamps: white temperature to sRGB, hex conversion. */
import type { LightState } from "@/flat/client";

export const DEFAULT_KELVIN = 2700;

const channel = (v: number) => Math.round(Math.min(255, Math.max(0, v)));
const hex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((v) => channel(v).toString(16).padStart(2, "0")).join("");

/** Approximation by Tanner Helland, good enough for 1800–9000 K. */
export function kelvinToHex(kelvin: number) {
  const t = kelvin / 100;
  const r = t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332;
  const g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  return hex(r, g, b);
}

/** The colour a lamp shines in, whether set as a colour or a white tone. */
export const lampColor = (s: LightState) => s.color ?? kelvinToHex(s.kelvin ?? DEFAULT_KELVIN);
