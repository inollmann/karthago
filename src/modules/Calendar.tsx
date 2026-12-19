import { CalendarDays } from "@/components/icons";
import { ModuleStandby } from "@/components/ModuleStandby";

export function Calendar() {
  return (
    <ModuleStandby
      icon={CalendarDays}
      title="Kalender"
      status="Kanal konfiguriert — keine Daten angebunden"
      description="Ereignisse mit Kategorien und Farben, Geburtstage mit einstellbarer Erinnerung, Einzel- und Serientermine, beteiligte Personen."
      planned={[
        "Ereignisse anlegen & kategorisieren (Farbe pro Kategorie)",
        "Geburtstagsliste mit Erinnerung (Tage vorher)",
        "Einzel- & Serientermine, optionale Start-/End-Uhrzeit",
        "Beteiligte Personen",
      ]}
      scaffoldLeft="Monat · Wochenraster"
      scaffoldRight="Geburtstage & Erinnerungen"
    />
  );
}
