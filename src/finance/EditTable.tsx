/* An editable table for the lists of the finance planner. */
import { Plus, Trash2 } from "lucide-react";
import { parseAmount } from "@/finance/model";

export type Column<T> = {
  key: keyof T & string;
  label: string;
  type: "text" | "money" | "percent" | "date" | "select";
  options?: Record<string, string> | string[];
  width?: string;
};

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
}: {
  rows: T[];
  columns: Column<T>[];
  onChange: (rows: T[]) => void;
  onAdd: () => void;
  addLabel: string;
  empty: string;
  /** Read-only value at the end of a row, e.g. the monthly amount */
  extra?: (row: T) => string;
}) {
  const set = (id: string, key: string, value: unknown) => onChange(rows.map((r) => (r.id === id ? { ...r, [key]: value } : r)));
  const template = [...columns.map((c) => c.width ?? "1fr"), ...(extra ? ["110px"] : []), "36px"].join(" ");
  return (
    <div className="fin-table">
      {rows.length > 0 && (
        <div className="fin-row fin-head" style={{ gridTemplateColumns: template }}>
          {columns.map((c) => (
            <span key={c.key} className={c.type === "money" || c.type === "percent" ? "num" : ""}>{c.label}</span>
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
