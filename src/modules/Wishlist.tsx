import { ListChecks } from "@/components/icons";
import { ModuleStandby } from "@/components/ModuleStandby";

export function Wishlist() {
  return (
    <ModuleStandby
      icon={ListChecks}
      title="Wunschlisten"
      status="Kanal konfiguriert — keine Daten angebunden"
      description="Pro Gegenstand mehrere Modelloptionen mit Notizen. Optional Idealo-Preisvergleich, falls die API verfügbar ist."
      planned={[
        "Gegenstand anlegen (z. B. Handy)",
        "Mehrere Optionen pro Gegenstand + Notizfelder",
        "Idealo-Preisvergleich (optional, falls verfügbar)",
        "Link zu idealo im Browser öffnen",
      ]}
      scaffoldLeft="Gegenstände · Optionen"
      scaffoldRight="Preisvergleich"
    />
  );
}
