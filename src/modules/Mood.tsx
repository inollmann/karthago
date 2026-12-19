import { Smile } from "@/components/icons";
import { ModuleStandby } from "@/components/ModuleStandby";

export function Mood() {
  return (
    <ModuleStandby
      icon={Smile}
      title="Mood-Tracker"
      status="Kanal konfiguriert — keine Daten angebunden"
      description="Tägliche Stimmung 0–10, Jahresverlauf, Jahresvergleiche, Farbskala von dunkelrot bis dunkelgrün, Durchschnitte für Jahr und Monate."
      planned={[
        "Tägliche Bewertung 0–10",
        "Jahresverlauf & Mehrjahresvergleich",
        "Farbskala 0 = dunkelrot, 10 = dunkelgrün",
        "Durchschnitte Jahr / Monate",
      ]}
      scaffoldLeft="Jahresverlauf"
      scaffoldRight="Vergleich & Ø"
    />
  );
}
