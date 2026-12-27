import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useHousehold } from "@/app/household";
import { search, type Hit, type HitKind } from "@/app/search";
import { pathOf } from "@/app/target";
import { useToday } from "@/app/useToday";
import { parse } from "@/calendar/model";
import { Search } from "@/components/icons";

const KIND: Record<HitKind, string> = { event: "Termin", birthday: "Geburtstag", purchase: "Kauf", recurring: "Fixkosten", wish: "Wunsch" };
const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const day = (k: string) => parse(k).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });

export function SearchBox() {
  const data = useHousehold();
  const today = useToday();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const { hits, more } = useMemo(() => search(data, query, today), [data, query, today]);
  const shown = open && query.trim() !== "";
  const current = Math.min(active, hits.length - 1);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      input.current?.focus();
      input.current?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pick = (hit: Hit) => {
    setQuery("");
    setOpen(false);
    input.current?.blur();
    navigate(pathOf(hit), { state: { hit } });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      if (shown) setOpen(false);
      else input.current?.blur();
    } else if (shown && data.ready && hits.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setActive((current + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length);
    } else if (shown && data.ready && hits.length && e.key === "Enter") pick(hits[current]);
    else return;
    e.preventDefault();
  };

  return (
    <div className="scan" role="search" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <Search />
      <input
        ref={input}
        type="search"
        role="combobox"
        placeholder="Termine, Käufe und Wünsche suchen"
        aria-label="Termine, Käufe und Wünsche suchen"
        aria-expanded={shown}
        aria-controls="scan-hits"
        aria-autocomplete="list"
        aria-activedescendant={shown && data.ready && hits.length ? `scan-hit-${current}` : undefined}
        autoComplete="off"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      {!query && <kbd>{MAC ? "⌘ K" : "Strg K"}</kbd>}
      {shown && (
        // The field keeps the focus while a hit is clicked
        <div className="scan-results" onMouseDown={(e) => e.preventDefault()}>
          {data.ready && hits.length > 0 && (
            <ul id="scan-hits" role="listbox" aria-label="Treffer">
              {hits.map((h, i) => (
                <li
                  key={h.kind + h.id}
                  id={`scan-hit-${i}`}
                  role="option"
                  aria-selected={i === current}
                  ref={(el) => void (i === current && el?.scrollIntoView({ block: "nearest" }))}
                  onMouseMove={() => setActive(i)}
                  onClick={() => pick(h)}
                >
                  <span className="chip">{KIND[h.kind]}</span>
                  <span className="scan-text">
                    <span className="title">{h.title}</span>
                    {h.detail && h.detail !== KIND[h.kind] && <span className="sub"> · {h.detail}</span>}
                  </span>
                  <span className="scan-value">
                    {h.amount !== undefined && <span>{eur(h.amount)}</span>}
                    {h.date && <span className="sub">{day(h.date)}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {(!data.ready || hits.length === 0 || more > 0) && (
            <p role="status">{!data.ready ? data.status : hits.length === 0 ? "Keine Treffer." : `${more} weitere Treffer. Ein genauerer Begriff grenzt sie ein.`}</p>
          )}
        </div>
      )}
    </div>
  );
}
