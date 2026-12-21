/* Panel contents: overview, one room, one lamp. */
import { useRef, type CSSProperties, type ReactNode } from "react";
import { flatClient, litLights, openOpenings, type FlatState, type LightState } from "@/flat/client";
import { kelvinToHex, lampColor } from "@/flat/color";
import { devices, lightById, lights, roomById, scenes, sensorValue, type DeviceDef, type LightDef, type RoomId } from "@/flat/devices";
import {
  Bot,
  ChevronLeft,
  DoorOpen,
  Droplets,
  Lightbulb,
  Minus,
  Moon,
  Plug,
  Plus,
  SlidersHorizontal,
  Thermometer,
  Tv,
  UserRound,
  WashingMachine,
  Wind,
  Zap,
} from "@/components/icons";

const send = flatClient.send;
const setLight = (id: string, set: Partial<LightState>) => send({ type: "light", id, set });
const num = (v: number, digits = 1) => v.toLocaleString("de-DE", { maximumFractionDigits: digits, minimumFractionDigits: digits });

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flat-group">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

/* Lamp tile: tap switches, sliding sideways dims ------------------------ */

function LightTile({ light, state, showRoom, onDetails }: { light: LightDef; state: LightState; showRoom?: boolean; onDetails: (id: string) => void }) {
  const drag = useRef<{ x: number; from: number; width: number; moved: boolean } | null>(null);
  const justDragged = useRef(false);
  const text = !state.on ? "Aus" : light.dim ? `${state.brightness} %` : "An";
  return (
    <div className={`flat-tile ${state.on ? "is-on" : ""}`} style={{ "--lamp": lampColor(state), "--level": state.on ? `${state.brightness}%` : "0%" } as CSSProperties}>
      <button
        type="button"
        className="flat-tile__main"
        aria-pressed={state.on}
        onPointerDown={(e) => {
          justDragged.current = false;
          if (light.dim) drag.current = { x: e.clientX, from: state.on ? state.brightness : 0, width: e.currentTarget.parentElement!.clientWidth, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          if (!d.moved && Math.abs(e.clientX - d.x) < 8) return;
          if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId);
          d.moved = justDragged.current = true;
          setLight(light.id, { on: true, brightness: Math.round(Math.min(100, Math.max(1, d.from + ((e.clientX - d.x) / d.width) * 100))) });
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onClick={() => {
          if (justDragged.current) justDragged.current = false;
          else setLight(light.id, { on: !state.on });
        }}
      >
        <Lightbulb />
        <span className="flat-tile__text">
          <span>{light.label}</span>
          <small>{showRoom ? `${roomById[light.room].label} · ${text}` : text}</small>
        </span>
      </button>
      {light.dim && (
        <button type="button" className="flat-tile__more" aria-label={`${light.label}: Helligkeit und Farbe`} onClick={() => onDetails(light.id)}>
          <SlidersHorizontal />
        </button>
      )}
    </div>
  );
}

/* Everything that is not a lamp ------------------------------------------ */

function Row({ icon, label, note, warn, children }: { icon: ReactNode; label: string; note: string; warn?: boolean; children?: ReactNode }) {
  return (
    <div className={`flat-row ${warn ? "is-warn" : ""}`}>
      {icon}
      <span className="flat-row__text">
        <span>{label}</span>
        <small>{note}</small>
      </span>
      {children}
    </div>
  );
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return <button type="button" role="switch" className="flat-switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

const ICONS = { tv: Tv, moon: Moon, zap: Zap, plug: Plug };

function Device({ device: d, state }: { device: DeviceDef; state: FlatState }) {
  if (d.type === "switch") {
    const on = state.switches[d.id];
    const Icon = ICONS[d.icon ?? "plug"];
    return (
      <Row icon={<Icon />} label={d.label} note={on ? (d.texts?.on ?? "An") : (d.texts?.off ?? "Aus")}>
        <Switch label={d.label} on={on} onChange={(next) => send({ type: "switch", id: d.id, on: next })} />
      </Row>
    );
  }
  if (d.type === "washer") {
    const minutes = state.washers[d.id];
    return <Row icon={<WashingMachine />} label={d.label} note={minutes === null ? "Aus" : `Läuft · noch ${minutes} min`} />;
  }
  if (d.type === "vacuum") {
    const v = state.vacuums[d.id];
    const text = { docked: "In der Station", cleaning: "Saugt gerade", returning: "Fährt zur Station" }[v.state];
    return (
      <Row icon={<Bot />} label={d.label} note={`${text} · Akku ${v.battery} %`}>
        <button type="button" className="flat-btn" onClick={() => send({ type: "vacuum", id: d.id, action: v.state === "cleaning" ? "dock" : "start" })}>
          {v.state === "cleaning" ? "Zur Station" : "Saugen"}
        </button>
      </Row>
    );
  }
  const { on, target } = state.heating[d.id];
  const step = (by: number) => send({ type: "heating", id: d.id, set: { on: true, target: Math.min(26, Math.max(5, target + by)) } });
  return (
    <Row icon={<Thermometer />} label={d.label} note={on ? "Heizt auf Zieltemperatur" : "Aus"}>
      <span className="flat-stepper">
        <button type="button" aria-label="Kälter" onClick={() => step(-0.5)}>
          <Minus />
        </button>
        <output>{num(target)}°</output>
        <button type="button" aria-label="Wärmer" onClick={() => step(0.5)}>
          <Plus />
        </button>
      </span>
    </Row>
  );
}

const Devices = ({ list, state }: { list: DeviceDef[]; state: FlatState }) => list.map((d) => <Device key={d.id} device={d} state={state} />);

function Openings({ state, room }: { state: FlatState; room?: RoomId }) {
  return openOpenings(state, room).map((o) => {
    // The name of a door usually says where it is
    const label = room || !o.window ? o.label : `${o.label} ${roomById[o.room].label}`;
    return <Row key={o.id} icon={o.window ? <Wind /> : <DoorOpen />} label={label} note="Offen" warn={o.window} />;
  });
}

function SceneChips({ room }: { room?: RoomId }) {
  return (
    <div className="flat-scenes">
      {scenes.filter((s) => s.room === room).map((s) => (
        <button key={s.id} type="button" onClick={() => send({ type: "scene", id: s.id })}>
          <span style={{ background: s.color }} />
          {s.label}
        </button>
      ))}
    </div>
  );
}

/* Panels ------------------------------------------------------------------- */

export function OverviewPanel({ state, onDetails }: { state: FlatState; onDetails: (id: string) => void }) {
  const lit = litLights(state);
  const household = devices.filter((d) => d.type === "vacuum" || d.type === "washer");
  const modes = devices.filter((d) => d.type === "switch" && !d.room);
  return (
    <>
      {[...new Set(scenes.map((s) => s.room))].map((room) => (
        <Group key={room ?? ""} title={room ? `Szenen · ${roomById[room].label}` : "Szenen"}>
          <SceneChips room={room} />
        </Group>
      ))}
      {lit.length > 0 && (
        <Group title="Eingeschaltet">
          <div className="flat-tiles">
            {lit.map((l) => (
              <LightTile key={l.id} light={l} state={state.lights[l.id]} showRoom onDetails={onDetails} />
            ))}
          </div>
        </Group>
      )}
      {(household.length > 0 || openOpenings(state).length > 0) && (
        <Group title="Haushalt">
          <Openings state={state} />
          <Devices list={household} state={state} />
        </Group>
      )}
      {modes.length > 0 && (
        <Group title="Modus">
          <Devices list={modes} state={state} />
        </Group>
      )}
    </>
  );
}

export function RoomPanel({ room, state, onDetails }: { room: RoomId; state: FlatState; onDetails: (id: string) => void }) {
  const { sensors } = roomById[room];
  const value = (ids: string[]) => sensorValue(state.sensors, ids);
  const t = value(sensors.temperature);
  const h = value(sensors.humidity);
  const co2 = value(sensors.co2);
  const here = sensors.presence && state.presence[sensors.presence];
  const own = lights.filter((l) => l.room === room);
  const lit = litLights(state, room);
  const things = devices.filter((d) => d.room === room);
  const open = openOpenings(state, room).length > 0;
  return (
    <>
      <div className="flat-climate">
        {t !== undefined && <span><Thermometer />{num(t)} °C</span>}
        {h !== undefined && <span><Droplets />{Math.round(h)} %</span>}
        {co2 !== undefined && <span><Wind />{Math.round(co2)} ppm CO₂</span>}
        {here && <span><UserRound />anwesend</span>}
        {t === undefined && h === undefined && co2 === undefined && <span>Keine Klimasensoren</span>}
      </div>
      {own.length > 0 && (
        <section className="flat-group">
          <div className="flat-group__head">
            <h2>Licht</h2>
            {lit.length > 0 && (
              <button type="button" className="flat-btn" onClick={() => send({ type: "lights-off", room })}>
                Raum aus
              </button>
            )}
          </div>
          <div className="flat-tiles">
            {own.map((l) => (
              <LightTile key={l.id} light={l} state={state.lights[l.id]} onDetails={onDetails} />
            ))}
          </div>
        </section>
      )}
      {scenes.some((s) => s.room === room) && (
        <Group title="Szenen">
          <SceneChips room={room} />
        </Group>
      )}
      {(things.length > 0 || open) && (
        <Group title="Geräte">
          <Openings state={state} room={room} />
          <Devices list={things} state={state} />
        </Group>
      )}
      {own.length === 0 && things.length === 0 && !open && (
        <p className="flat-empty">Hier ist noch kein steuerbares Gerät eingerichtet.</p>
      )}
    </>
  );
}

const SWATCHES = ["#ff3b30", "#ff7a1a", "#ffd21f", "#34c759", "#22d3c5", "#2f6bff", "#9a4dff", "#ff4fa3"];
const SWATCH_NAMES = ["Rot", "Orange", "Gelb", "Grün", "Türkis", "Blau", "Lila", "Pink"];

export function LightDetails({ id, state, onBack }: { id: string; state: FlatState; onBack: () => void }) {
  const light = lightById[id];
  const s = state.lights[id];
  const [k0, k1] = light.kelvin ?? [2200, 6500];
  return (
    <div className="flat-details" style={{ "--lamp": lampColor(s) } as CSSProperties}>
      <div className="flat-details__head">
        <button type="button" className="flat-round" aria-label="Zurück" onClick={onBack}>
          <ChevronLeft />
        </button>
        <span className="flat-row__text">
          <span>{light.label}</span>
          <small>{roomById[light.room].label}</small>
        </span>
        <Switch label={light.label} on={s.on} onChange={(on) => setLight(id, { on })} />
      </div>
      {light.dim && (
        <label className="flat-range">
          <span>
            Helligkeit <output>{s.on ? `${s.brightness} %` : "Aus"}</output>
          </span>
          <input
            type="range"
            min={1}
            max={100}
            value={s.brightness}
            style={{ "--track": `linear-gradient(90deg, var(--lamp) ${s.on ? s.brightness : 0}%, var(--surface-3) 0)` } as CSSProperties}
            onChange={(e) => setLight(id, { on: true, brightness: +e.target.value })}
          />
        </label>
      )}
      {light.kelvin && (
        <label className="flat-range">
          <span>
            Weißton <output>{s.color ? "Farbe aktiv" : `${s.kelvin} K`}</output>
          </span>
          <input
            type="range"
            min={k0}
            max={k1}
            step={50}
            value={s.kelvin}
            style={{ "--track": `linear-gradient(90deg, ${kelvinToHex(k0)}, ${kelvinToHex((k0 + k1) / 2)}, ${kelvinToHex(k1)})` } as CSSProperties}
            onChange={(e) => setLight(id, { on: true, kelvin: +e.target.value, color: null })}
          />
        </label>
      )}
      {light.color && (
        <div className="flat-swatches" role="group" aria-label="Farbe">
          {SWATCHES.map((c, i) => (
            <button key={c} type="button" aria-label={SWATCH_NAMES[i]} aria-pressed={s.color === c} style={{ background: c }} onClick={() => setLight(id, { on: true, color: c })} />
          ))}
        </div>
      )}
      {!light.dim && <p className="flat-empty">Diese Leuchte lässt sich nur ein- und ausschalten.</p>}
    </div>
  );
}
