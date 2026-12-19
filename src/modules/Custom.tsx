import { Boxes } from "@/components/icons";
import { ModuleStandby } from "@/components/ModuleStandby";

export function Custom() {
  return (
    <ModuleStandby
      icon={Boxes}
      title="Custom-Module"
      status="Kein Modul angelegt"
      description="Eigene Module in der App anlegen — mit eigenem Feldschema und Auswertungen. Eine vollständige Config-Datei pro Modul, importierbar."
      planned={[
        "Modul-Editor mit frei definierbaren Feldern",
        "Visualisierungen aus den eigenen Daten",
        "Config-Datei pro Modul (automatisch generiert)",
        "Module per Config importieren",
      ]}
      scaffoldLeft="Feldschema"
      scaffoldRight="Auswertung"
    />
  );
}
