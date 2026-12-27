/*
 * "+" in the top bar: adds a purchase, an event or a wish from every page.
 * The dialog closes only once the server has confirmed the entry.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useToday } from "@/app/useToday";
import { EMPTY as CALENDAR, newId, type CalEvent, type CalendarData } from "@/calendar/model";
import { Plus, X } from "@/components/icons";
import { StoreGate } from "@/components/StoreStatus";
import { useStore } from "@/data/store";
import { EMPTY as FINANCE, parseAmount, withSnapshot, type FinanceData, type Purchase } from "@/finance/model";
import { EMPTY as WISHES, type Wish, type WishData } from "@/wishlist/model";

const KINDS = { purchase: "Kauf", event: "Termin", wish: "Wunsch" } as const;
type Kind = keyof typeof KINDS;

export function QuickAdd() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn btn--primary btn--plus" type="button" aria-label="Neuer Eintrag" title="Neuer Eintrag" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Plus />
      </button>
      {open && <QuickDialog close={() => setOpen(false)} />}
    </>
  );
}

function QuickDialog({ close }: { close: () => void }) {
  const finance = useStore<FinanceData>("finance", FINANCE);
  const calendar = useStore<CalendarData>("calendar", CALENDAR);
  const wishes = useStore<WishData>("wishlist", WISHES);
  const today = useToday();
  const dialog = useRef<HTMLDialogElement>(null);
  const first = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<Kind>("purchase");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("");
  const [picked, setPicked] = useState<Partial<Record<Kind, string>>>({});
  const [error, setError] = useState<string | null>(null);
  // open: being filled in, sent: on its way, tried: the first attempt to save is over
  const [phase, setPhase] = useState<"open" | "sent" | "tried">("open");
  const store = { purchase: finance, event: calendar, wish: wishes }[kind];

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  useEffect(() => {
    if (store.state !== "laden") first.current?.focus();
  }, [kind, store.state === "laden"]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (phase === "tried" && store.state === "gespeichert") close();
  }, [phase, store.state, close]);

  // The category of the latest purchase is the most likely one
  const latest = finance.value.purchases.reduce<Purchase | null>((a, p) => (!a || p.date >= a.date ? p : a), null)?.category;
  const options: Record<Kind, [string, string][]> = {
    purchase: finance.value.categories.map((c) => [c, c]),
    event: calendar.value.categories.map((c) => [c.id, c.name]),
    wish: wishes.value.lists.map((l) => [l.id, l.name]),
  };
  const wanted = picked[kind] ?? (kind === "purchase" ? latest : undefined);
  const choice = options[kind].some(([v]) => v === wanted) ? wanted! : (options[kind][0]?.[0] ?? "");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (phase !== "open") return;
    const name = title.trim();
    if (!name) return setError("Bitte gib einen Namen ein.");
    if (kind === "purchase") {
      const value = parseAmount(amount);
      if (!value) return setError("Bitte gib einen gültigen Betrag ein, z. B. 12,50.");
      const purchase: Purchase = { id: newId(), date, title: name, amount: value, category: choice };
      // Like every change of the finances, it records the net worth of this month
      finance.update((d) => withSnapshot({ ...d, purchases: [...d.purchases, purchase] }, today.slice(0, 7)));
    } else if (kind === "event") {
      const event: CalEvent = { id: newId(), title: name, date, start: time || undefined, category: choice || undefined, repeat: "none", people: [] };
      calendar.update((d) => ({ ...d, events: [...d.events, event] }));
    } else {
      const wish: Wish = { id: newId(), list: choice, title: name, priority: 2, status: "offen", options: [], created: today };
      wishes.update((d) => ({ ...d, wishes: [...d.wishes, wish] }));
    }
    setError(null);
    setPhase("sent");
    await store.retry();
    setPhase("tried");
  };

  return (
    <dialog ref={dialog} className="quick" aria-labelledby="quick-title" onClose={close}>
      <div className="quick-head">
        <h2 id="quick-title">Neuer Eintrag</h2>
        <button className="icon-btn" type="button" aria-label="Schließen" onClick={close}>
          <X />
        </button>
      </div>
      <div className="fin-tabs" role="group" aria-label="Art des Eintrags">
        {(Object.keys(KINDS) as Kind[]).map((k) => (
          <button key={k} type="button" className={k === kind ? "on" : ""} aria-pressed={k === kind} disabled={phase !== "open"} onClick={() => (setKind(k), setError(null))}>
            {KINDS[k]}
          </button>
        ))}
      </div>
      <StoreGate store={store}>
        {/* While a save fails, the entry waits in the app; sending it again would add it twice */}
        <form className="cal-form" onSubmit={submit} inert={phase !== "open"} noValidate>
          <label>
            {kind === "purchase" ? "Was" : kind === "event" ? "Titel" : "Wunsch"}
            <input ref={first} value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          {kind === "purchase" && (
            <label>
              Betrag €
              <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0,00" />
            </label>
          )}
          {kind !== "wish" && (
            <div className={kind === "event" ? "cal-two" : undefined}>
              <label>
                Datum
                <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
              </label>
              {kind === "event" && (
                <label>
                  Uhrzeit (optional)
                  <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
                </label>
              )}
            </div>
          )}
          <label>
            {kind === "wish" ? "Liste" : "Kategorie"}
            <select value={choice} onChange={(e) => setPicked((p) => ({ ...p, [kind]: e.target.value }))}>
              {options[kind].map(([v, label]) => (
                <option key={v} value={v}>{label}</option>
              ))}
            </select>
          </label>
          {error && <p className="quick-error" role="alert">{error}</p>}
          <button className="btn btn--primary" type="submit">
            {phase === "open" ? `${KINDS[kind]} hinzufügen` : store.state === "fehler" ? "Noch nicht gespeichert" : "Speichert …"}
          </button>
        </form>
      </StoreGate>
    </dialog>
  );
}
