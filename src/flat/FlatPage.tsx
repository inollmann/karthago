/*
 * Module "Wohnung": the flat in 3D plus a panel with the same controls.
 *
 * The 3D view shows where things are and lets you switch lamps in place. The
 * panel holds the frequent actions, so none of them needs a camera move. It
 * is also the keyboard/screen-reader path and the fallback without WebGL or
 * without a readable model.
 */
import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTheme } from "@/app/ThemeProvider";
import { flatClient, litLights, openWindows, useFlatState } from "@/flat/client";
import { homeName, isShown, roomById, rooms, type RoomId } from "@/flat/devices";
import { homeErrors } from "@/flat/home";
import { LightDetails, OverviewPanel, RoomPanel } from "@/flat/Panel";
import type { Insets, Peek } from "@/flat/scene/CameraRig";
import { LightbulbOff, RotateCcw } from "@/components/icons";

const FlatScene = lazy(() => import("@/flat/scene/FlatScene"));

const NO_PEEK: Peek = { yaw: 0, tilt: 0 };
const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));

function hasWebGL() {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

/** Keeps the panel usable when the 3D view fails. */
class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** An own home.json with mistakes: say what is wrong instead of showing the example. */
export const FlatPage = () => (homeErrors.length > 0 ? <HomeErrors /> : <Flat />);

function HomeErrors() {
  return (
    <div className="flat-errors">
      <h1>home.json lässt sich nicht verwenden</h1>
      <ul>
        {homeErrors.slice(0, 12).map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ul>
      {homeErrors.length > 12 && <p>und {homeErrors.length - 12} weitere</p>}
      <p>Korrigiere die Datei im Ordner „home“ und lade die Seite neu. Alle Felder sind in docs/flat.md beschrieben.</p>
    </div>
  );
}

function Flat() {
  const state = useFlatState();
  const { theme } = useTheme();
  const webgl = useMemo(hasWebGL, []);
  const [room, setRoom] = useState<RoomId | null>(null);
  const [details, setDetails] = useState<string | null>(null);
  const [peek, setPeek] = useState(NO_PEEK);
  const [ready, setReady] = useState(false);
  const page = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [insets, setInsets] = useState<Insets | null>(null);

  const go = useCallback((next: RoomId | null) => {
    setRoom(next);
    setDetails(null);
    setPeek(NO_PEEK);
  }, []);

  // The camera frames the flat in the area that the panel leaves free
  useEffect(() => {
    const measure = () => {
      const a = page.current!.getBoundingClientRect();
      const b = panel.current!.getBoundingClientRect();
      const docked = b.width > a.width * 0.8;
      const next = docked
        ? { top: 84, right: 14, bottom: a.bottom - b.top + 14, left: 14 }
        : { top: 70, right: a.right - b.left + 24, bottom: 24, left: 24 };
      setInsets((old) => (old && JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(page.current!);
    ro.observe(panel.current!);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (details) setDetails(null);
      else go(null);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [details, go]);

  const onReady = useCallback(() => setReady(true), []);
  const lit = litLights(state).length;
  const windows = openWindows(state);
  const summary = [
    lit === 0 ? "Alle Lichter aus" : lit === 1 ? "1 Licht an" : `${lit} Lichter an`,
    windows.length === 1 ? `Fenster ${roomById[windows[0].room].label} offen` : windows.length > 1 ? `${windows.length} Fenster offen` : null,
  ].filter(Boolean);

  const noModel = (
    <div className="flat-hint">
      <p>
        Die 3D-Ansicht ist auf diesem Gerät nicht verfügbar.
        <br />
        Alle Geräte lassen sich über die Liste steuern.
      </p>
    </div>
  );

  return (
    <div className="flat" ref={page}>
      {webgl ? (
        <div className="flat-stage" aria-hidden="true">
          <SceneBoundary fallback={noModel}>
            <Suspense fallback={null}>
              {insets && (
                <FlatScene
                  state={state}
                  room={room && isShown(room) ? room : null}
                  dark={theme === "dark"}
                  insets={insets}
                  peek={peek}
                  onReady={onReady}
                  onToggle={(id) => flatClient.send({ type: "light", id, set: { on: !state.lights[id].on } })}
                  onDim={(id, brightness) => flatClient.send({ type: "light", id, set: { on: true, brightness } })}
                  onDetails={setDetails}
                  onRoom={go}
                  onPeek={(dx, dy) => setPeek((p) => ({ yaw: clamp(p.yaw - dx * 0.005, 0.9), tilt: clamp(p.tilt + dy * 0.004, 0.45) }))}
                />
              )}
            </Suspense>
            {!ready && <div className="flat-hint">3D-Ansicht wird geladen …</div>}
          </SceneBoundary>
        </div>
      ) : (
        noModel
      )}

      <header className="flat-head">
        <h1>
          {room ? roomById[room].label : homeName}
          {flatClient.mode === "demo" && (
            <span className="flat-demo" title="Erfundene Werte. Es werden keine echten Geräte geschaltet.">
              Demo
            </span>
          )}
        </h1>
        <p role="status">{summary.join(" · ")}</p>
      </header>

      <div className="flat-actions">
        {peek !== NO_PEEK && (
          <button type="button" className="flat-round" aria-label="Ansicht zurücksetzen" title="Ansicht zurücksetzen" onClick={() => setPeek(NO_PEEK)}>
            <RotateCcw />
          </button>
        )}
        <button type="button" className="flat-alloff" disabled={lit === 0} onClick={() => flatClient.send({ type: "lights-off" })}>
          <LightbulbOff />
          Alles aus
        </button>
      </div>

      <section className="flat-panel" ref={panel} aria-label="Steuerung">
        <nav className="flat-tabs" aria-label="Räume">
          <button type="button" aria-pressed={!room} onClick={() => go(null)}>
            Alle
          </button>
          {rooms.map((r) => (
            <button key={r.id} type="button" aria-pressed={room === r.id} onClick={() => go(r.id)}>
              {r.label}
              {litLights(state, r.id).length > 0 && <span className="flat-tabs__lit" aria-label="Licht an" />}
            </button>
          ))}
        </nav>
        <div className="flat-panel__body" key={details ?? room ?? "all"}>
          {details ? (
            <LightDetails id={details} state={state} onBack={() => setDetails(null)} />
          ) : room ? (
            <RoomPanel room={room} state={state} onDetails={setDetails} />
          ) : (
            <OverviewPanel state={state} onDetails={setDetails} />
          )}
        </div>
      </section>
    </div>
  );
}
