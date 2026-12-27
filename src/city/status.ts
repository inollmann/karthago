/*
 * Live status of each module, as shown by the status details in the city.
 * Reads the stored data of the modules and the state of the flat.
 *
 * Colours are concrete hex values because three.js cannot read CSS variables.
 * They mirror the tokens in styles/tokens.css.
 */
import { useMemo, useSyncExternalStore } from "react";
import { useHousehold, type Household } from "@/app/household";
import type { ModuleId } from "@/app/modules";
import { useToday } from "@/app/useToday";
import { itemsByDay, type CalendarData } from "@/calendar/model";
import { budgetUse, incomePerMonth, leftIn, type FinanceData } from "@/finance/model";
import { flatClient, litLights, openWindows } from "@/flat/client";
import { homeErrors } from "@/flat/home";
import { formatRating, recentAverage, type MoodData } from "@/mood/model";
import { openWishes, type WishData } from "@/wishlist/model";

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

const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

/** The budget that is used the most; without budgets, what is left of the income */
function financeStatus(data: FinanceData, today: string): ModuleStatus {
  const month = today.slice(0, 7);
  const [top] = budgetUse(data, month).filter((b) => b.budget.limit > 0).sort((a, b) => b.share - a.share);
  if (top) {
    const color = top.share < 0.8 ? MOOD_SCALE[8] : top.share <= 1 ? WARN : DANGER;
    return { color, text: `Budget ${top.budget.name.trim() || "ohne Namen"} zu ${Math.round(top.share * 100)} % ausgeschöpft`, active: true };
  }
  if (incomePerMonth(data) > 0) {
    const left = leftIn(data, month);
    return { color: left < 0 ? DANGER : MOOD_SCALE[8], text: `Übrig diesen Monat: ${eur(left)}`, active: true };
  }
  return { color: LINEN, text: "Noch kein Budget angelegt", active: false };
}

function calendarStatus(data: CalendarData, today: string): ModuleStatus {
  const items = itemsByDay(data, today, today).get(today) ?? [];
  if (items.length === 0) return { color: LINEN, text: "Heute keine Termine", active: false };
  const [first] = items;
  return {
    color: WARN,
    text: items.length === 1 ? `Heute: ${first.title}${first.time ? `, ${first.time}` : ""}` : `${items.length} Termine heute`,
    count: items.length,
    active: true,
  };
}

function wishStatus(data: WishData): ModuleStatus {
  const count = openWishes(data).length;
  return { color: PURPLE, text: count === 0 ? "Keine offenen Wünsche" : count === 1 ? "1 offener Wunsch" : `${count} offene Wünsche`, count, active: count > 0 };
}

function moodStatus(data: MoodData, today: string): ModuleStatus {
  const average = recentAverage(data.days, today);
  if (average === null) return { color: LINEN, text: "Keine Bewertung in den letzten 7 Tagen", active: false };
  return { color: MOOD_SCALE[Math.round(average)], text: `Stimmung der letzten 7 Tage: Ø ${formatRating(average)} von 10`, active: true };
}

/** Warm lamp light in the windows of the residential quarter */
const LAMPLIGHT = "#ffb454";

function flatStatus(): ModuleStatus {
  if (homeErrors.length > 0) return { color: DANGER, text: "home.json ist fehlerhaft", active: true };
  const s = flatClient.snapshot();
  const lit = litLights(s).length;
  const open = openWindows(s).length;
  const text = [
    flatClient.mode === "demo" ? "Demo" : null,
    lit === 0 ? "Alle Lichter aus" : lit === 1 ? "1 Licht an" : `${lit} Lichter an`,
    open === 0 ? null : open === 1 ? "1 Fenster offen" : `${open} Fenster offen`,
  ];
  return { color: LAMPLIGHT, text: text.filter(Boolean).join(" · "), count: lit, active: lit > 0 };
}

/** A string, so that the city renders again only when the status really changes */
const flatSnapshot = () => JSON.stringify(flatStatus());

/** While the stored data is missing, no module may claim that it is empty */
function dataStatus(h: Household, today: string): Pick<Record<ModuleId, ModuleStatus>, "finanzen" | "kalender" | "wuensche" | "mood"> {
  if (h.ready) return { finanzen: financeStatus(h.finance, today), kalender: calendarStatus(h.calendar, today), wuensche: wishStatus(h.wishes), mood: moodStatus(h.mood, today) };
  const none: ModuleStatus = { color: LINEN, text: h.status, count: 0, active: false };
  return { finanzen: none, kalender: none, wuensche: none, mood: none };
}

export const NO_MODULE: ModuleStatus = { color: LINEN, text: "Kein Modul zugeordnet", active: false };

export function useModuleStatus(): Record<ModuleId, ModuleStatus> {
  const household = useHousehold();
  const today = useToday();
  const flat = useSyncExternalStore(flatClient.subscribe, flatSnapshot);
  return useMemo(
    () => ({
      ...dataStatus(household, today),
      uebersicht: { color: household.problem ? DANGER : ACCENT, text: household.status, active: household.ready || household.problem },
      wohnung: JSON.parse(flat) as ModuleStatus,
      custom: { color: LINEN, text: "Noch keine Custom-Module", count: 0, active: false },
      einstellungen: { color: LINEN, text: `Version ${__VERSION__}`, active: false },
      profil: { color: LINEN, text: "Einzelnutzer", active: false },
    }),
    [household, today, flat],
  );
}
