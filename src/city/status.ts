/*
 * Live status of each module, as shown by the status details in the city.
 * Reads the synthetic demo data for now; will read from the API later.
 *
 * Colours are concrete hex values because three.js cannot read CSS variables.
 * They mirror the tokens in styles/tokens.css.
 */
import type { ModuleId } from "@/app/modules";
import { flatClient, litLights, openWindows } from "@/flat/client";
import { homeErrors } from "@/flat/home";
import { moodToday, nextAppointments, openWishes, spendByCategory } from "@/data/synthetic";

export type ModuleStatus = {
  /** Colour of the status detail (fire, banner, …) */
  color: string;
  /** German one-line status text */
  text: string;
  /** Optional count, e.g. for the market awnings */
  count?: number;
  /** false = nothing to report; the detail stays neutral or unlit */
  active: boolean;
};

export const ACCENT = "#19f7c7";
export const WARN = "#f5a524";
export const DANGER = "#ff5c5c";
/** Undyed linen: the neutral colour of cloth details */
export const LINEN = "#e4dccb";
/** Tyrian purple, the dye Phoenician Carthage was famous for */
export const PURPLE = "#7b2d6b";

/** Mood scale 0..10, dark red → dark green, same as --m0..--m10 */
export const MOOD_SCALE = [
  "#7a1d1d", "#9a2a1d", "#b8401e", "#cf5a22", "#e07a2a", "#d8a23a",
  "#b9c43a", "#8acf4a", "#4fc46a", "#2bbf85", "#19f7c7",
];

// Demo budget: will come from the finance module once it exists.
const MONTHLY_BUDGET = 2300;

function financeStatus(): ModuleStatus {
  const spent = spendByCategory.reduce((s, c) => s + c.value, 0);
  const used = spent / MONTHLY_BUDGET;
  const pct = Math.round(used * 100);
  const color = used < 0.8 ? MOOD_SCALE[8] : used <= 1 ? WARN : DANGER;
  return { color, text: `Budget zu ${pct} % ausgeschöpft`, active: true };
}

function calendarStatus(): ModuleStatus {
  const today = nextAppointments.filter((a) => a.tag === "Heute");
  if (today.length === 0) return { color: LINEN, text: "Heute keine Termine", active: false };
  const first = today[0];
  return {
    color: WARN,
    text: today.length === 1 ? `Heute: ${first.title}, ${first.time.split(" ")[1] ?? ""}`.trim() : `${today.length} Termine heute`,
    count: today.length,
    active: true,
  };
}

/** Warm lamp light in the windows of the residential quarter */
const LAMPLIGHT = "#ffb454";

function flatStatus(): ModuleStatus {
  if (homeErrors.length > 0) return { color: DANGER, text: "home.json ist fehlerhaft", active: true };
  const s = flatClient.snapshot();
  const lit = litLights(s).length;
  const open = openWindows(s).length;
  const text = [
    lit === 0 ? "Alle Lichter aus" : lit === 1 ? "1 Licht an" : `${lit} Lichter an`,
    open === 0 ? null : open === 1 ? "1 Fenster offen" : `${open} Fenster offen`,
  ];
  return { color: LAMPLIGHT, text: text.filter(Boolean).join(" · "), count: lit, active: lit > 0 };
}

const statusByModule: Record<ModuleId, () => ModuleStatus> = {
  uebersicht: () => ({ color: ACCENT, text: "Alle Module verbunden", active: true }),
  finanzen: financeStatus,
  kalender: calendarStatus,
  wuensche: () => ({
    color: PURPLE,
    text: `${openWishes.length} offene Wünsche`,
    count: openWishes.length,
    active: openWishes.length > 0,
  }),
  mood: () => ({ color: MOOD_SCALE[moodToday], text: `Stimmung heute: ${moodToday} von 10`, active: true }),
  wohnung: flatStatus,
  custom: () => ({ color: LINEN, text: "Noch keine Custom-Module", count: 0, active: false }),
  einstellungen: () => ({ color: WARN, text: "Datenbank nicht verbunden", active: true }),
  profil: () => ({ color: LINEN, text: "Einzelnutzer", active: false }),
};

export function moduleStatus(id: ModuleId | null): ModuleStatus {
  if (!id) return { color: LINEN, text: "Kein Modul zugeordnet", active: false };
  return statusByModule[id]();
}
