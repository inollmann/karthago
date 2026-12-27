import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useTheme } from "@/app/ThemeProvider";
import { modules, isModuleId } from "@/app/modules";
import { useHousehold } from "@/app/household";
import { buildings } from "@/city/buildings";
import { useCityAssignments } from "@/city/assignments";
import { flatClient, useFlatState } from "@/flat/client";
import { RotateCcw } from "@/components/icons";

export function Settings() {
  const { theme, toggle } = useTheme();
  const { assignments, assign, reset } = useCityAssignments();
  const { hash } = useLocation();
  const { status } = useHousehold();
  useFlatState(); // Shows when Home Assistant connects

  // The city links here (#stadt) when a building has no module yet
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [hash]);
  return (
    <div className="canvas">
      <div className="console-head">
        <div>
          <h1>Einstellungen</h1>
          <p className="sub">Konsolen-Einstellungen. Modulspezifische Konfiguration folgt mit dem jeweiligen Loop.</p>
        </div>
      </div>
      <div className="grid">
        <section className="panel span-12">
          <div className="panel-head">
            <span className="label">Darstellung</span>
            <span className="tag">Konsole</span>
          </div>
          <div className="row-item">
            <span className="chip">Theme</span>
            <span>
              <span className="title">{theme === "dark" ? "Dark · Leitwarte bei Nacht" : "Light · Day Console"}</span>
              <span className="sub"> · Standard ist Dark</span>
            </span>
            <button className="btn" type="button" onClick={toggle}>
              Zu {theme === "dark" ? "Light" : "Dark"} wechseln
            </button>
          </div>
          <div className="row-item">
            <span className="chip">Sprache</span>
            <span>
              <span className="title">Deutsch</span>
              <span className="sub"> · Englisch folgt später</span>
            </span>
            <span />
          </div>
        </section>

        <section className="panel span-12" id="stadt">
          <div className="panel-head">
            <span className="label">Stadt · Zuordnung der Bauwerke</span>
            <button className="btn btn--quiet" type="button" onClick={reset}>
              <RotateCcw />
              Standard
            </button>
          </div>
          <p className="sub" style={{ color: "var(--text-dim)", margin: "var(--sp-2) 0 var(--sp-3)", maxWidth: "var(--measure)" }}>
            Lege fest, welches Modul ein Bauwerk der Startseite öffnet. Wählst du ein Modul, das schon einem
            anderen Bauwerk gehört, tauschen die beiden Bauwerke ihre Module.
          </p>
          {buildings.map((b) => (
            <div className="row-item assign-row" key={b.id}>
              <span className="chip">Bauwerk</span>
              <label htmlFor={`assign-${b.id}`}>
                <span className="title">{b.name}</span>
                <span className="sub"> · {b.note}</span>
              </label>
              <select
                id={`assign-${b.id}`}
                className="select"
                value={assignments[b.id] ?? ""}
                onChange={(e) => assign(b.id, isModuleId(e.target.value) ? e.target.value : null)}
              >
                <option value="">— frei —</option>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </section>

        <section className="panel span-12">
          <div className="panel-head">
            <span className="label">System</span>
          </div>
          <div className="row-item">
            <span className="chip">Host</span>
            <span className="title">{window.location.host}</span>
            <span />
          </div>
          <div className="row-item">
            <span className="chip">Daten</span>
            <span className="title">Auf dem eigenen Server</span>
            <span className="amount">{status}</span>
          </div>
          <div className="row-item">
            <span className="chip">Smart Home</span>
            <span className="title">Home Assistant</span>
            <span className="amount">{flatClient.mode === "live" ? "verbunden" : "nicht verbunden, Demo-Werte"}</span>
          </div>
          <div className="row-item">
            <span className="chip">Version</span>
            <span className="title">Karthago {__VERSION__}</span>
            <span />
          </div>
          <div className="row-item assign-row">
            <span className="chip">Lizenz</span>
            <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
              <span className="title">Nur für nicht-kommerzielle Nutzung</span>
              <span className="sub"> · {__LICENSE_NOTICE__}</span>
            </span>
            <a className="btn" href="https://polyformproject.org/licenses/noncommercial/1.0.0" target="_blank" rel="noreferrer">
              Lizenztext
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
