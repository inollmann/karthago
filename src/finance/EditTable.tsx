/* An editable table for the lists of the finance planner. */
import { useState } from "react";
import { Check, Plus, Trash2, X } from "lucide-react";
import { parseAmount } from "@/finance/model";

export type Column<T> = {
  key: keyof T & string;
  label: string;
  /** `confirmed`: money that only changes when the change is confirmed, see onConfirm */
  type: "text" | "money" | "percent" | "date" | "select" | "confirmed";
  options?: Record<string, string> | string[];
  width?: string;
};

const day = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });

/**
 * A value that is only taken over with the check button or Enter. Leaving the field
 * keeps the draft, marked as not confirmed; Escape or the cross discards it.
 */
function ConfirmCell({ value, updated, label, onConfirm }: { value: number; updated?: string; label: string; onConfirm: (v: number) => void }) {
  const current = value === 0 && !updated ? "" : show(value, "money");
  const [draft, setDraft] = useState<string | null>(null);
  const parsed = draft === null ? undefined : parseAmount(draft);
  const dirty = draft !== null && draft !== current;
  const confirm = () => {
    if (parsed === undefined) return;
    onConfirm(parsed);
    setDraft(null);
  };
  return (
    <div className={`fin-confirm${dirty ? " dirty" : ""}`}>
      <input
        className="num"
        aria-label={label}
        inputMode="decimal"
        placeholder="0,00"
        value={draft ?? current}
        aria-invalid={dirty && parsed === undefined}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") confirm();
          if (e.key === "Escape") setDraft(null);
        }}
      />
      {dirty ? (
        <span className="fin-confirm__actions">
          <button className="icon-btn" type="button" aria-label={`${label} bestätigen`} title="Bestätigen (Enter)" disabled={parsed === undefined} onClick={confirm}>
            <Check size={15} />
          </button>
          <button className="icon-btn" type="button" aria-label="Änderung verwerfen" title="Verwerfen (Esc)" onClick={() => setDraft(null)}>
            <X size={15} />
          </button>
        </span>
      ) : (
        <span className="fin-confirm__stamp">{updated ? `Stand ${day(updated)}` : "nicht bestätigt"}</span>
      )}
    </div>
  );
}

const show = (v: unknown, type: Column<unknown>["type"]) =>
  typeof v !== "number" ? String(v ?? "") : type === "money" ? v.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : v.toLocaleString("de-DE");

export function EditTable<T extends { id: string }>({
  rows,
  columns,
  onChange,
  onAdd,
  addLabel,
  empty,
  extra,
  onConfirm,
}: {
  rows: T[];
  columns: Column<T>[];
  onChange: (rows: T[]) => void;
  onAdd: () => void;
  addLabel: string;
  empty: string;
  /** Read-only value at the end of a row, e.g. the monthly amount */
  extra?: (row: T) => string;
  /** For columns of type `confirmed` */
  onConfirm?: (row: T, key: string, value: number) => void;
}) {
  const set = (id: string, key: string, value: unknown) => onChange(rows.map((r) => (r.id === id ? { ...r, [key]: value } : r)));
  const template = [...columns.map((c) => c.width ?? "1fr"), ...(extra ? ["110px"] : []), "36px"].join(" ");
  return (
    <div className="fin-table">
      {rows.length > 0 && (
        <div className="fin-row fin-head" style={{ gridTemplateColumns: template }}>
          {columns.map((c) => (
            <span key={c.key} className={c.type === "money" || c.type === "percent" || c.type === "confirmed" ? "num" : ""}>{c.label}</span>
          ))}
          {extra && <span className="num">pro Monat</span>}
          <span />
        </div>
      )}
      {rows.length === 0 && <p className="fin-empty">{empty}</p>}
      {rows.map((r) => (
        <div key={r.id} className="fin-row" style={{ gridTemplateColumns: template }}>
          {columns.map((c) => {
            const v = r[c.key];
            const label = `${c.label}`;
            if (c.type === "select") {
              const opts = Array.isArray(c.options) ? Object.fromEntries(c.options.map((o) => [o, o])) : c.options!;
              return (
                <select key={c.key} aria-label={label} value={String(v)} onChange={(e) => set(r.id, c.key, e.target.value)}>
                  {!(String(v) in opts) && <option value={String(v)}>{String(v)}</option>}
                  {Object.entries(opts).map(([k, l]) => (
                    <option key={k} value={k}>{l}</option>
                  ))}
                </select>
              );
            }
            if (c.type === "confirmed")
              return (
                <ConfirmCell
                  key={c.key}
                  label={label}
                  value={Number(v ?? 0)}
                  updated={(r as { updated?: string }).updated}
                  onConfirm={(value) => onConfirm?.(r, c.key, value)}
                />
              );
            if (c.type === "money" || c.type === "percent")
              return (
                <input
                  key={`${c.key}-${String(v)}`}
                  className="num"
                  aria-label={label}
                  inputMode="decimal"
                  // Zero shows as a placeholder, so typing needs no deleting first
                  defaultValue={v === 0 ? "" : show(v, c.type)}
                  placeholder={c.type === "money" ? "0,00" : "0"}
                  onFocus={(e) => e.target.select()}
                  onBlur={(e) => set(r.id, c.key, parseAmount(e.target.value) ?? 0)}
                />
              );
            return <input key={c.key} aria-label={label} type={c.type === "date" ? "date" : "text"} value={String(v ?? "")} onChange={(e) => set(r.id, c.key, e.target.value)} />;
          })}
          {extra && <span className="num fin-extra">{extra(r)}</span>}
          <button className="icon-btn" type="button" aria-label="Zeile löschen" onClick={() => onChange(rows.filter((x) => x.id !== r.id))}>
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      <button className="btn btn--quiet" type="button" onClick={onAdd}>
        <Plus size={15} /> {addLabel}
      </button>
    </div>
  );
}
