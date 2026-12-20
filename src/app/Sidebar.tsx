import { useState, type MouseEvent } from "react";
import { Link, NavLink } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import { Mark } from "@/components/Mark";
import { home, modules } from "@/app/modules";

type Entry = { to: string; label: string; meta?: string; icon: LucideIcon };

const main: Entry[] = modules
  .filter((m) => m.slot === "main")
  .map((m) => ({ to: m.path, label: m.label, meta: m.meta, icon: m.icon }));

const foot: Entry[] = modules
  .filter((m) => m.slot === "foot")
  .map((m) => ({ to: m.path, label: m.label, icon: m.icon }));

function RailLink({ entry, onPick }: { entry: Entry; onPick: (e: MouseEvent<HTMLElement>) => void }) {
  const Icon = entry.icon;
  return (
    <NavLink to={entry.to} end={entry.to === "/"} className="loop" title={entry.label} onClick={onPick}>
      <span className="lamp" aria-hidden="true" />
      <span className="loop-icon">
        <Icon />
      </span>
      <span className="loop-label">
        <span className="name">{entry.label}</span>
        {entry.meta && <span className="meta">{entry.meta}</span>}
      </span>
    </NavLink>
  );
}

export function Sidebar() {
  // After a click with the mouse the rail folds in, until the pointer has left it once
  const [rest, setRest] = useState(false);
  const pick = (e: MouseEvent<HTMLElement>) => {
    if (e.detail === 0) return; // keyboard: keep the focus where it is
    setRest(true);
    e.currentTarget.blur();
  };
  return (
    <nav className={`rail${rest ? " rail--rest" : ""}`} aria-label="Modul-Navigation" onMouseLeave={() => setRest(false)}>
      {/* The logo leads to the start page (the 3D city) */}
      <Link to={home.path} className="rail-mark" aria-label="Karthago – zur Stadt" title="Zur Stadt" onClick={pick}>
        <span className="glyph">
          <Mark size={24} />
        </span>
        <span className="wordmark" aria-hidden="true" />
      </Link>

      <div className="rail-section-label">Loops</div>
      <div className="rail-loops">
        {main.map((e) => (
          <RailLink key={e.to} entry={e} onPick={pick} />
        ))}
      </div>

      <div className="rail-foot">
        {foot.map((e) => (
          <RailLink key={e.to} entry={e} onPick={pick} />
        ))}
      </div>
    </nav>
  );
}
