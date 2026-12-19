/*
 * Synthetische Demo-Daten für die Karthago-Konsole.
 * NICHT REAL — Platzhalter, bis das Backend angebunden ist.
 * Keine faktischen Behauptungen; Werte sind illustrativ.
 */

export const balanceTrend = [
  8240, 8110, 8430, 8900, 9120, 8780, 9340, 9210, 9680, 9520, 10140, 10480,
];

export type RingCat = { name: string; value: number; color: string };

export const spendByCategory: RingCat[] = [
  { name: "Wohnen", value: 980, color: "#3a4650" },
  { name: "Essen", value: 420, color: "#19f7c7" },
  { name: "Versicherung", value: 210, color: "#5b6770" },
  { name: "Transport", value: 165, color: "#8290a0" },
  { name: "Sonstiges", value: 240, color: "#2f3743" },
];

export type Appt = { time: string; title: string; sub: string; tag?: string };

export const nextAppointments: Appt[] = [
  { time: "Mi 18:30", title: "Zahnarzt", sub: "Routine, Dr. Weber", tag: "Heute" },
  { time: "Do 09:00", title: "Wochenplanung", sub: "Wiederkehrend" },
  { time: "Fr 20:00", title: "Konzert", sub: "Trianon, Hamburg" },
  { time: "So", title: "Mamas Geburtstag", sub: "Erinnerung 3 Tage vorher", tag: "Erinnerung" },
];

export type Wish = { name: string; opt: string; price?: string; tag: string };

export const openWishes: Wish[] = [
  { name: "Smartphone", opt: "Galaxy S26", price: "ab 899 €", tag: "2 Optionen" },
  { name: "Kopfhörer", opt: "Sony WH-1000XM6", price: "ab 349 €", tag: "1 Option" },
  { name: "Schreibtischstuhl", opt: "ergonomisch", tag: "Idee" },
];

export type Purchase = { date: string; title: string; sub: string; amount: number; cat: string };

export const recentPurchases: Purchase[] = [
  { date: "14.08", title: "Wocheneinkauf", sub: "Beleg hinterlegt", amount: -84.2, cat: "Essen" },
  { date: "13.08", title: "Tanken", sub: "—", amount: -62.4, cat: "Transport" },
  { date: "11.08", title: "Buch: Der Schwarm", sub: "—", amount: -14.95, cat: "Sonstiges" },
  { date: "09.08", title: "Miete", sub: "Festbetrag", amount: -980, cat: "Wohnen" },
];

export const moodToday = 7;
export const moodAvgMonth = 6.4;

// 31 Tageswerte des aktuellen Monats (0..10 oder null)
export const moodMonth: (number | null)[] = [
  6, 7, 5, null, 8, 7, 6, 5, 4, 6, 7, 8, 9, 7, 6, 5, 6, 7, 8, 7, 6, 6, 5, 4,
  6, 7, 8, 7, 6, 7, 7,
];

export type WeekDay = {
  dn: string;
  dt: number;
  today?: boolean;
  events: { label: string; alt?: boolean }[];
};

export const week: WeekDay[] = [
  { dn: "Mo", dt: 11, events: [{ label: "Standup" }] },
  { dn: "Di", dt: 12, events: [{ label: "Einkauf" }] },
  { dn: "Mi", dt: 13, events: [{ label: "Zahnarzt 18:30" }, { label: "Miete fällig", alt: true }] },
  { dn: "Do", dt: 14, events: [{ label: "Wochenplanung" }] },
  { dn: "Fr", dt: 15, events: [{ label: "Konzert 20:00" }] },
  { dn: "Sa", dt: 16, events: [] },
  { dn: "So", dt: 17, events: [{ label: "Mamas Geburtstag" }] },
];
