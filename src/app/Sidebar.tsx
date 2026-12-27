import { useState, type MouseEvent } from "react";
import { Link, NavLink } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import { Mark } from "@/components/Mark";
import { useHousehold } from "@/app/household";
import { home, modules, type ModuleId } from "@/app/modules";
import { useToday } from "@/app/useToday";
import { formatRating, recentAverage } from "@/mood/model";
import { openWishes } from "@/wishlist/model";

type Entry = { id: ModuleId; to: string; label: string; meta?: string; icon: LucideIcon };

const main: Entry[] = modules
  .filter((m) => m.slot === "main")
  .map((m) => ({ id: m.id, to: m.path, label: m.label, meta: m.meta, icon: m.icon }));

const foot: Entry[] = modules
  .filter((m) => m.slot === "foot")
  .map((m) => ({ id: m.id, to: m.path, label: m.label, icon: m.icon }));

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

/** Second lines with live values. Until the data is loaded, the fixed ones stay. */
function useLiveMeta(): Partial<Record<ModuleId, string>> {
  const { wishes, mood, ready } = useHousehold();
  const today = useToday();
  if (!ready) return {};
  const average = recentAverage(mood.days, today);
  return {
    wuensche: `${openWishes(wishes).length} offen`,
    mood: average === null ? "Keine aktuelle Bewertung" : `Ø 7 Tage · ${formatRating(average)}`,
  };
}

export function Sidebar() {
  const live = useLiveMeta();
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
          <RailLink key={e.to} entry={{ ...e, meta: live[e.id] ?? e.meta }} onPick={pick} />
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
