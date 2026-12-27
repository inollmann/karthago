/*
 * The stored data of all modules together, for what shows more than one of
 * them: dashboard, city, sidebar and settings.
 */
import { useMemo } from "react";
import { EMPTY as CALENDAR, type CalendarData } from "@/calendar/model";
import type { SaveState } from "@/data/document";
import { useStore } from "@/data/store";
import { EMPTY as FINANCE, type FinanceData } from "@/finance/model";
import { EMPTY as MOOD, type MoodData } from "@/mood/model";
import { EMPTY as WISHES, type WishData } from "@/wishlist/model";

/** The state of all documents is the first of these that any of them has */
const ORDER: SaveState[] = ["ungeladen", "fehler", "laden", "speichert", "gespeichert", "bereit"];

export type Household = {
  finance: FinanceData;
  calendar: CalendarData;
  wishes: WishData;
  mood: MoodData;
  state: SaveState;
  signedOut: boolean;
  /** All documents are loaded; before that, the values are only empty defaults */
  ready: boolean;
  problem: boolean;
  /** German one-line text for the state */
  status: string;
  retry: () => void;
};

export function useHousehold(): Household {
  const finance = useStore<FinanceData>("finance", FINANCE);
  const calendar = useStore<CalendarData>("calendar", CALENDAR);
  const wishes = useStore<WishData>("wishlist", WISHES);
  const mood = useStore<MoodData>("mood", MOOD);
  const stores = [finance, calendar, wishes, mood];
  const states = stores.map((s) => s.state);
  const state = ORDER.find((s) => states.includes(s)) ?? "bereit";
  const signedOut = stores.some((s) => s.signedOut);
  // One document can fail to save while another one is still loading
  const ready = !states.includes("laden") && !states.includes("ungeladen");
  const retries = stores.map((s) => s.retry);

  return useMemo(
    () => ({
      finance: finance.value,
      calendar: calendar.value,
      wishes: wishes.value,
      mood: mood.value,
      state,
      signedOut,
      ready,
      problem: state === "ungeladen" || state === "fehler",
      status: signedOut
        ? "Abgemeldet"
        : state === "ungeladen"
          ? "Daten nicht geladen"
          : state === "fehler"
            ? "Änderungen nicht gespeichert"
            : state === "laden"
              ? "Daten werden geladen"
              : "Alle Daten geladen",
      retry: () => retries.forEach((r) => r()),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [finance.value, calendar.value, wishes.value, mood.value, state, signedOut, ready, ...retries],
  );
}
