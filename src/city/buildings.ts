/*
 * Landmark buildings of the city scene.
 *
 * Each landmark is a historical structure of Punic Carthage (c. 150 BC) that
 * can host one module. The default assignment lives in DEFAULT_ASSIGNMENTS;
 * the user can override it in Settings (see assignments.tsx).
 *
 * `detail` names the status element built into the landmark. It shows the
 * live state of whichever module is assigned to the building, in a way that
 * fits the building's purpose (a sacrificial fire, a harbour banner, …).
 */
import type { ModuleId } from "@/app/modules";

export type BuildingId =
  | "byrsa"
  | "handelshafen"
  | "admiralitaet"
  | "agora"
  | "markt"
  | "megara"
  | "hannibal"
  | "neubau";

export type StatusDetail =
  | "altar-fire" // fire on the altar in front of a temple
  | "harbour-banner" // banner on the customs tower
  | "beacon" // signal fire on top of the admiralty tower
  | "stoa-banners" // cloth banners hanging between stoa columns
  | "awnings" // market stall awnings, coloured ones count items
  | "fire-bowl" // tripod fire bowl in a garden shrine
  | "lit-windows" // lamplight in the windows of a courtyard house
  | "crane-pennant"; // pennant on a construction crane

export type BuildingDef = {
  id: BuildingId;
  /** German UI name */
  name: string;
  /** German one-line historical note shown in the label */
  note: string;
  /** Ground position (x, z) of the landmark's centre in scene units */
  at: [number, number];
  /** Height above the ground where the hover label is anchored */
  labelHeight: number;
  detail: StatusDetail;
};

export const buildings: BuildingDef[] = [
  {
    id: "byrsa",
    name: "Eshmun-Tempel auf der Byrsa",
    note: "Burgberg und größtes Heiligtum der Stadt",
    at: [-12, -33],
    labelHeight: 18,
    detail: "altar-fire",
  },
  {
    id: "handelshafen",
    name: "Handelshafen",
    note: "Langgestrecktes Becken für Handelsschiffe",
    at: [4, 48],
    labelHeight: 8,
    detail: "harbour-banner",
  },
  {
    id: "admiralitaet",
    name: "Admiralitätsinsel",
    note: "Kommandoturm im runden Kriegshafen (Kothon)",
    at: [7, 25],
    labelHeight: 7,
    detail: "beacon",
  },
  {
    id: "agora",
    name: "Agora",
    note: "Öffentlicher Platz mit Säulenhalle",
    at: [17, 2],
    labelHeight: 7,
    detail: "stoa-banners",
  },
  {
    id: "markt",
    name: "Marktviertel",
    note: "Händlerstände zwischen Agora und Seemauer",
    at: [28, -14],
    labelHeight: 6,
    detail: "awnings",
  },
  {
    id: "megara",
    name: "Gärten von Megara",
    note: "Heiligtum in den Gärten der Vorstadt",
    at: [22, -76],
    labelHeight: 7,
    detail: "fire-bowl",
  },
  {
    id: "hannibal",
    name: "Hannibal-Viertel",
    note: "Punisches Wohnviertel am Hang der Byrsa",
    at: [-29, -13],
    labelHeight: 9,
    detail: "lit-windows",
  },
  {
    id: "neubau",
    name: "Neubauviertel",
    note: "Baustelle am Rand der Stadt",
    at: [-47, 14],
    labelHeight: 10,
    detail: "crane-pennant",
  },
];

export const buildingById = Object.fromEntries(buildings.map((b) => [b.id, b])) as Record<BuildingId, BuildingDef>;

export type CityAssignments = Record<BuildingId, ModuleId | null>;

export const DEFAULT_ASSIGNMENTS: CityAssignments = {
  byrsa: "uebersicht",
  handelshafen: "finanzen",
  admiralitaet: "einstellungen",
  agora: "kalender",
  markt: "wuensche",
  megara: "mood",
  hannibal: "wohnung",
  neubau: "custom",
};
