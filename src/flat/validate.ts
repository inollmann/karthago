/*
 * Checks home.json and explains problems in German.
 *
 * Structure comes from home.schema.json, which editors use as well. Only the
 * JSON Schema keywords that occur there are implemented. References between
 * items (rooms, lights) are checked separately.
 */
import type { HomeFile } from "@/flat/home";

type Schema = {
  $ref?: string;
  type?: string;
  enum?: string[];
  required?: string[];
  properties?: Record<string, Schema>;
  additionalProperties?: boolean | Schema;
  items?: Schema;
  minItems?: number;
  maxItems?: number;
  minimum?: number;
  maximum?: number;
  pattern?: string;
  format?: string;
  $defs?: Record<string, Schema>;
};

const TYPE_NAMES: Record<string, string> = { string: "ein Text", number: "eine Zahl", boolean: "true oder false", array: "eine Liste", object: "ein Objekt" };
const typeOf = (v: unknown) => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v);

function check(v: unknown, schema: Schema, root: Schema, path: string, out: string[]) {
  if (schema.$ref) schema = root.$defs![schema.$ref.split("/").pop()!];
  const at = path || "home.json";
  if (schema.enum && !schema.enum.includes(v as string)) return void out.push(`${at}: erlaubt sind ${schema.enum.join(", ")}`);
  if (schema.type && typeOf(v) !== schema.type) return void out.push(`${at}: muss ${TYPE_NAMES[schema.type]} sein`);
  if (typeof v === "string") {
    if (schema.pattern && !new RegExp(schema.pattern).test(v)) out.push(`${at}: „${v}“ hat nicht die erwartete Form`);
    if (schema.format === "regex") {
      try {
        new RegExp(v);
      } catch {
        out.push(`${at}: „${v}“ ist kein gültiges Suchmuster`);
      }
    }
  } else if (typeof v === "number") {
    if (schema.minimum !== undefined && v < schema.minimum) out.push(`${at}: muss mindestens ${schema.minimum} sein`);
    if (schema.maximum !== undefined && v > schema.maximum) out.push(`${at}: darf höchstens ${schema.maximum} sein`);
  } else if (Array.isArray(v)) {
    const { minItems = 0, maxItems = Infinity } = schema;
    if (v.length < minItems || v.length > maxItems) out.push(`${at}: braucht ${minItems === maxItems ? `genau ${minItems}` : `mindestens ${minItems}`} Einträge`);
    v.forEach((item, i) => {
      const name = (item as { id?: unknown } | null)?.id;
      check(item, schema.items ?? {}, root, `${path}[${i}]${typeof name === "string" ? ` (${name})` : ""}`, out);
    });
  } else if (typeof v === "object" && v) {
    const rest = schema.additionalProperties;
    for (const key of schema.required ?? []) if (!(key in v)) out.push(`${at}: „${key}“ fehlt`);
    for (const [key, value] of Object.entries(v)) {
      const sub = schema.properties && Object.hasOwn(schema.properties, key) ? schema.properties[key] : typeof rest === "object" ? rest : undefined;
      if (sub) check(value, sub, root, path ? `${path}.${key}` : key, out);
      else if (rest === false) out.push(`${at}: „${key}“ ist unbekannt`);
    }
  }
}

export function validateHome(value: unknown, schema: object): string[] {
  const out: string[] = [];
  check(value, schema as Schema, schema as Schema, "", out);
  if (out.length) return out;

  const h = value as HomeFile;
  const roomIds = new Set(h.rooms.map((r) => r.id));
  const lightIds = new Set(h.lights?.map((l) => l.id));
  for (const r of h.rooms)
    for (const [x0, z0, x1, z1] of r.area) if (x1 <= x0 || z1 <= z0) out.push(`Raum „${r.id}“: area erwartet [x0, z0, x1, z1] mit x0 < x1 und z0 < z1`);
  for (const list of ["rooms", "lights", "openings", "devices", "scenes"] as const) {
    const seen = new Set<string>();
    for (const item of h[list] ?? []) {
      if (seen.has(item.id)) out.push(`${list}: „${item.id}“ kommt doppelt vor`);
      seen.add(item.id);
      const room = "room" in item ? item.room : undefined;
      if (room !== undefined && !roomIds.has(room)) out.push(`${list} „${item.id}“: den Raum „${room}“ gibt es nicht`);
    }
  }
  h.passages?.forEach((p, i) => {
    if (!roomIds.has(p.room)) out.push(`passages[${i}]: den Raum „${p.room}“ gibt es nicht`);
  });
  for (const s of h.scenes ?? [])
    for (const id of Object.keys(s.lights ?? {})) if (!lightIds.has(id)) out.push(`Szene „${s.id}“: die Leuchte „${id}“ gibt es nicht`);
  return out;
}
