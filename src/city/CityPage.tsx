/*
 * Start page: a 3D model of Punic Carthage. Each landmark opens a module.
 *
 * Desktop: hover highlights a landmark and shows its label, click opens the
 * module. Compact (phones): a fixed portrait view; tapping a landmark selects
 * it and shows a card with its status and an "Öffnen" button.
 * The landmark list beside the scene is the keyboard/screen-reader path and
 * the fallback when WebGL is unavailable.
 */
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { moduleById, type ModuleDef } from "@/app/modules";
import { useTheme } from "@/app/ThemeProvider";
import { buildings, buildingById, type BuildingId } from "@/city/buildings";
import { useCityAssignments } from "@/city/assignments";
import { NO_MODULE, useModuleStatus } from "@/city/status";
import type { BuildingState, CitySceneCtx } from "@/city/scene/context";
import { ArrowRight, RotateCcw, X } from "@/components/icons";

const CityScene = lazy(() => import("@/city/scene/CityScene"));

function useMedia(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return match;
}

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function CityPage() {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const { assignments } = useCityAssignments();
  const status = useModuleStatus();
  const compact = useMedia("(max-width: 720px), (pointer: coarse)");
  const webgl = useMemo(hasWebGL, []);
  const [hovered, setHovered] = useState<BuildingId | null>(null);
  const [moved, setMoved] = useState(false);
  const [reset, setReset] = useState(0);
  const [selected, setSelected] = useState<BuildingId | null>(null);

  useEffect(() => () => void (document.body.style.cursor = ""), []);

  const state = useMemo(() => {
    const out = {} as Record<BuildingId, BuildingState>;
    for (const b of buildings) {
      const id = assignments[b.id];
      out[b.id] = { module: id ? moduleById[id] : null, status: id ? status[id] : NO_MODULE };
    }
    return out;
  }, [assignments, status]);

  const open = (id: BuildingId) => {
    const m = state[id].module;
    navigate(m ? m.path : "/einstellungen#stadt");
  };

  const ctx: CitySceneCtx = {
    highlighted: compact ? selected : hovered,
    setHovered,
    activate: (id) => (compact ? setSelected((s) => (s === id ? null : id)) : open(id)),
    state,
    compact,
    dusk: theme === "dark",
  };

  const card = compact && selected ? { id: selected, def: buildingById[selected], ...state[selected] } : null;

  return (
    <div className={`city ${compact ? "city--compact" : ""}`}>
      {webgl ? (
        <div className="city-stage" aria-hidden="true">
          <Suspense fallback={<div className="city-loading">Karthago wird errichtet …</div>}>
            <CityScene ctx={ctx} reset={reset} onMoved={() => setMoved(true)} />
          </Suspense>
        </div>
      ) : (
        <div className="city-loading">3D-Ansicht nicht verfügbar – wähle ein Bauwerk aus der Liste.</div>
      )}

      <header className="city-head">
        <h1>Karthago</h1>
        <p>{compact ? "Tippe auf ein Bauwerk." : "Wähle ein Bauwerk, um ein Modul zu öffnen."}</p>
      </header>

      {!compact && moved && (
        <button
          type="button"
          className="city-reset"
          onClick={() => {
            setReset((n) => n + 1);
            setMoved(false);
          }}
        >
          <RotateCcw />
          Ansicht zurücksetzen
        </button>
      )}

      {!compact && (
        <nav className="city-index" aria-label="Bauwerke und Module">
          <ul>
            {buildings.map((b) => (
              <IndexItem
                key={b.id}
                name={b.name}
                module={state[b.id].module}
                color={state[b.id].status.color}
                active={hovered === b.id}
                onEnter={() => setHovered(b.id)}
                onLeave={() => setHovered(null)}
                onOpen={() => open(b.id)}
              />
            ))}
          </ul>
        </nav>
      )}

      {compact && !card && (
        <nav className="city-chips" aria-label="Bauwerke und Module">
          {buildings.map((b) => (
            <button key={b.id} type="button" className="city-chip" onClick={() => setSelected(b.id)}>
              {state[b.id].module?.label ?? b.name}
            </button>
          ))}
        </nav>
      )}

      {card && (
        <section className="city-card" aria-live="polite">
          <button type="button" className="icon-btn city-card__close" aria-label="Auswahl schließen" onClick={() => setSelected(null)}>
            <X />
          </button>
          <span className="city-card__module">{card.module?.label ?? "Kein Modul zugeordnet"}</span>
          <span className="city-card__name">{card.def.name}</span>
          <span className="city-card__note">{card.def.note}</span>
          <span className="city-card__status">
            <span className="city-label__dot" style={{ background: card.status.color }} />
            {card.status.text}
          </span>
          <button type="button" className="btn btn--primary" onClick={() => open(card.id)}>
            {card.module ? `${card.module.label} öffnen` : "Zuordnen"}
            <ArrowRight />
          </button>
        </section>
      )}
    </div>
  );
}

function IndexItem({
  name,
  module,
  color,
  active,
  onEnter,
  onLeave,
  onOpen,
}: {
  name: string;
  module: ModuleDef | null;
  color: string;
  active: boolean;
  onEnter: () => void;
  onLeave: () => void;
  onOpen: () => void;
}) {
  const Icon = module?.icon;
  return (
    <li>
      <button
        type="button"
        className={`city-index__item ${active ? "is-active" : ""}`}
        onMouseEnter={onEnter}
        onMouseLeave={onLeave}
        onFocus={onEnter}
        onBlur={onLeave}
        onClick={onOpen}
      >
        <span className="city-index__icon">{Icon && <Icon />}</span>
        <span className="city-index__text">
          <span className="city-index__module">{module?.label ?? "Frei"}</span>
          <span className="city-index__name">{name}</span>
        </span>
        <span className="city-label__dot" style={{ background: color }} />
      </button>
    </li>
  );
}
