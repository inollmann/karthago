import { Wallet } from "@/components/icons";
import { ModuleStandby } from "@/components/ModuleStandby";

export function Finance() {
  return (
    <ModuleStandby
      icon={Wallet}
      title="Finanzen"
      status="Kanal konfiguriert — keine Daten angebunden"
      description="Regelmäßige Ausgaben, Einnahmen, Vermögen und Besitz; Käufe mit Belegen, Budgets und Auswertungen (Vermögensverlauf, Haushaltsring, Sankey)."
      planned={[
        "Regelmäßige Ausgaben (woch./mon./quartal./jährl.) + Kategorien",
        "Einnahmequellen, Geldvermögen & Wertanlagen mit Zins",
        "Käufe mit Beleg-Upload und filterbarer Historie",
        "Mehrere Budgets mit wählbarer Kategorie-Zuordnung",
        "Diagramme: Vermögensverlauf, Ring, Sankey",
      ]}
      scaffoldLeft="Buchungsliste · Historie"
      scaffoldRight="Vermögensverlauf"
    />
  );
}
