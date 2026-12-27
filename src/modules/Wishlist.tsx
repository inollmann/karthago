import { useState } from "react";
import { Check, ChevronDown, ExternalLink, Plus, Search, Trash2 } from "lucide-react";
import { useTarget } from "@/app/target";
import { useStore } from "@/data/store";
import { StoreGate, StoreTag } from "@/components/StoreStatus";
import { EMPTY, idealoUrl, newId, parsePrice, priceOf, safeUrl, totalOf, type Option, type Wish, type WishData } from "@/wishlist/model";

const euro = (n: number | null) => (n === null ? "–" : n.toLocaleString("de-DE", { style: "currency", currency: "EUR" }));
const PRIORITY = { 1: "Hoch", 2: "Mittel", 3: "Niedrig" } as const;
type Update = (change: (old: WishData) => WishData) => void;

export function Wishlist() {
  const store = useStore<WishData>("wishlist", EMPTY);
  const { value: data, update } = store;
  const [listId, setListId] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [showBought, setShowBought] = useState(false);
  const [title, setTitle] = useState("");
  const list = data.lists.find((l) => l.id === listId) ?? data.lists[0];

  useTarget(store.state, (hit) => {
    const wish = data.wishes.find((w) => w.id === hit.id);
    if (!wish) return;
    setListId(wish.list);
    setShowBought(wish.status === "gekauft");
    setOpen(wish.id);
  });

  const setWish = (id: string, patch: Partial<Wish>) => update((d) => ({ ...d, wishes: d.wishes.map((w) => (w.id === id ? { ...w, ...patch } : w)) }));
  const add = () => {
    if (!title.trim() || !list) return;
    const wish: Wish = { id: newId(), list: list.id, title: title.trim(), priority: 2, status: "offen", options: [], created: new Date().toISOString().slice(0, 10) };
    update((d) => ({ ...d, wishes: [...d.wishes, wish] }));
    setTitle("");
    setOpen(wish.id);
  };

  const wishes = data.wishes
    .filter((w) => w.list === list?.id && (showBought ? w.status === "gekauft" : w.status === "offen"))
    .sort((a, b) => a.priority - b.priority || a.title.localeCompare(b.title, "de"));

  return (
    <div className="canvas wishes">
      <div className="console-head">
        <div>
          <h1>Wunschlisten</h1>
          <p className="sub">Wünsche mit mehreren Modelloptionen, Preisen und Notizen.</p>
        </div>
        <StoreTag store={store} />
      </div>

      <StoreGate store={store}>
        <div className="grid">
          <Lists data={data} update={update} current={list?.id} select={(id) => (setListId(id), setOpen(null))} />

          <section className="panel span-8">
            <div className="panel-head">
              <span className="label">{list?.name ?? "Keine Liste"}</span>
              <span className="wl-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={!showBought} className={!showBought ? "on" : ""} onClick={() => setShowBought(false)}>
                  Offen
                </button>
                <button type="button" role="tab" aria-selected={showBought} className={showBought ? "on" : ""} onClick={() => setShowBought(true)}>
                  Gekauft
                </button>
              </span>
            </div>
            {list && !showBought && (
              <form
                className="wl-add"
                onSubmit={(e) => {
                  e.preventDefault();
                  add();
                }}
              >
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Neuer Wunsch, z. B. Smartphone" aria-label="Neuer Wunsch" />
                <button className="btn btn--primary" type="submit" disabled={!title.trim()}>
                  <Plus size={16} /> Hinzufügen
                </button>
              </form>
            )}
            {wishes.length === 0 && <p className="wl-empty">{showBought ? "Noch nichts gekauft." : "Keine offenen Wünsche."}</p>}
            <ul className="wl-items">
              {wishes.map((w) => (
                <WishRow key={w.id} wish={w} open={open === w.id} toggle={() => setOpen(open === w.id ? null : w.id)} set={(p) => setWish(w.id, p)} update={update} />
              ))}
            </ul>
          </section>
        </div>
      </StoreGate>
    </div>
  );
}

function Lists({ data, update, current, select }: { data: WishData; update: Update; current?: string; select: (id: string) => void }) {
  return (
    <section className="panel span-4">
      <div className="panel-head">
        <span className="label">Listen</span>
        <button
          className="btn btn--quiet"
          type="button"
          onClick={() => {
            const id = newId();
            update((d) => ({ ...d, lists: [...d.lists, { id, name: "Neue Liste" }] }));
            select(id);
          }}
        >
          <Plus size={15} /> Liste
        </button>
      </div>
      <ul className="wl-lists">
        {data.lists.map((l) => {
          const { sum, unpriced } = totalOf(data.wishes, l.id);
          const count = data.wishes.filter((w) => w.list === l.id && w.status === "offen").length;
          return (
            <li key={l.id} className={l.id === current ? "on" : ""}>
              {l.id === current ? (
                <input value={l.name} aria-label="Name der Liste" onChange={(e) => update((d) => ({ ...d, lists: d.lists.map((x) => (x.id === l.id ? { ...x, name: e.target.value } : x)) }))} />
              ) : (
                <button type="button" onClick={() => select(l.id)}>
                  {l.name}
                </button>
              )}
              <span className="wl-sum">
                {count} offen · {euro(sum)}
                {unpriced > 0 && ` + ${unpriced} ohne Preis`}
              </span>
              {l.id === current && data.lists.length > 1 && (
                <button
                  className="icon-btn"
                  type="button"
                  aria-label={`Liste ${l.name} löschen`}
                  title={count || data.wishes.some((w) => w.list === l.id) ? "Nur leere Listen lassen sich löschen" : "Liste löschen"}
                  disabled={data.wishes.some((w) => w.list === l.id)}
                  onClick={() => {
                    update((d) => ({ ...d, lists: d.lists.filter((x) => x.id !== l.id) }));
                    select(data.lists.find((x) => x.id !== l.id)!.id);
                  }}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function WishRow({ wish, open, toggle, set, update }: { wish: Wish; open: boolean; toggle: () => void; set: (p: Partial<Wish>) => void; update: Update }) {
  const price = priceOf(wish);
  const setOption = (id: string, patch: Partial<Option>) => set({ options: wish.options.map((o) => (o.id === id ? { ...o, ...patch } : o)) });
  return (
    <li className={`wl-item p${wish.priority}${open ? " open" : ""}`}>
      <button type="button" className="wl-summary" aria-expanded={open} onClick={toggle}>
        <span className="wl-title">{wish.title}</span>
        <span className="wl-meta">
          {PRIORITY[wish.priority]} · {wish.options.length} {wish.options.length === 1 ? "Option" : "Optionen"}
        </span>
        <span className="wl-price">{euro(price)}</span>
        <ChevronDown size={16} className="wl-chev" />
      </button>
      {open && (
        <div className="wl-detail">
          <div className="wl-fields">
            <label>
              Titel
              <input value={wish.title} onChange={(e) => set({ title: e.target.value })} />
            </label>
            <label>
              Priorität
              <select value={wish.priority} onChange={(e) => set({ priority: Number(e.target.value) as Wish["priority"] })}>
                {Object.entries(PRIORITY).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </label>
            <label className="wide">
              Notiz
              <textarea rows={2} value={wish.note ?? ""} onChange={(e) => set({ note: e.target.value || undefined })} />
            </label>
          </div>

          <div className="wl-options-head">
            <span className="label">Modelloptionen</span>
            <button className="btn btn--quiet" type="button" onClick={() => set({ options: [...wish.options, { id: newId(), name: "" }] })}>
              <Plus size={15} /> Option
            </button>
          </div>
          {wish.options.length === 0 && <p className="wl-empty">Noch keine Option, z. B. ein bestimmtes Modell.</p>}
          <ul className="wl-options">
            {wish.options.map((o) => {
              const link = safeUrl(o.url);
              const query = o.name.trim() || wish.title;
              return (
                <li key={o.id} className={wish.chosen === o.id ? "chosen" : ""}>
                  <button
                    type="button"
                    className="wl-choose"
                    aria-pressed={wish.chosen === o.id}
                    title={wish.chosen === o.id ? "Gewählt" : "Als Wahl markieren"}
                    onClick={() => set({ chosen: wish.chosen === o.id ? undefined : o.id })}
                  >
                    <Check size={14} />
                  </button>
                  <input className="wl-oname" value={o.name} placeholder="Modell" aria-label="Modell" onChange={(e) => setOption(o.id, { name: e.target.value })} />
                  <input
                    className="wl-oprice"
                    key={`${o.id}-${o.price}`}
                    defaultValue={o.price === undefined ? "" : o.price.toLocaleString("de-DE")}
                    placeholder="Preis €"
                    inputMode="decimal"
                    aria-label="Preis in Euro"
                    onBlur={(e) => setOption(o.id, { price: parsePrice(e.target.value) })}
                  />
                  <input className="wl-ourl" value={o.url ?? ""} placeholder="Link zum Angebot" aria-label="Link" onChange={(e) => setOption(o.id, { url: e.target.value || undefined })} />
                  <input className="wl-onote" value={o.note ?? ""} placeholder="Notiz" aria-label="Notiz zur Option" onChange={(e) => setOption(o.id, { note: e.target.value || undefined })} />
                  <span className="wl-links">
                    {link && (
                      <a className="icon-btn" href={link} target="_blank" rel="noreferrer noopener" title="Angebot öffnen" aria-label="Angebot öffnen">
                        <ExternalLink size={15} />
                      </a>
                    )}
                    <a className="icon-btn" href={idealoUrl(query)} target="_blank" rel="noreferrer noopener" title={`„${query}“ bei idealo suchen`} aria-label={`${query} bei idealo suchen`}>
                      <Search size={15} />
                    </a>
                    <button className="icon-btn" type="button" aria-label="Option löschen" onClick={() => set({ options: wish.options.filter((x) => x.id !== o.id), chosen: wish.chosen === o.id ? undefined : wish.chosen })}>
                      <Trash2 size={15} />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="wl-actions">
            <button className="btn" type="button" onClick={() => set({ status: wish.status === "offen" ? "gekauft" : "offen" })}>
              {wish.status === "offen" ? "Als gekauft markieren" : "Wieder offen"}
            </button>
            <button className="btn btn--quiet wl-delete" type="button" onClick={() => update((d) => ({ ...d, wishes: d.wishes.filter((w) => w.id !== wish.id) }))}>
              <Trash2 size={15} /> Wunsch löschen
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
