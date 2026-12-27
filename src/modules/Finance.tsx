import { useMemo, useState } from "react";
import { useTarget } from "@/app/target";
import { useStore } from "@/data/store";
import { StoreGate, StoreTag } from "@/components/StoreStatus";
import { Ring } from "@/components/Charts";
import { EditTable } from "@/finance/EditTable";
import { Tax } from "@/finance/Tax";
import { Sankey, WorthChart } from "@/finance/charts";
import {
  ASSET_KINDS,
  EMPTY,
  INTERVALS,
  budgetUse,
  categoryColor,
  confirmValue,
  fixedPerMonth,
  incomePerMonth,
  leftIn,
  moneyFlow,
  monthly,
  netWorth,
  newId,
  parseAmount,
  forecast,
  TREND_MONTHS,
  purchasesIn,
  savingsPerMonth,
  spendingParts,
  withSnapshot,
  worthHistory,
  type FinanceData,
} from "@/finance/model";

const TABS = ["Übersicht", "Fixkosten", "Einnahmen", "Vermögen", "Käufe", "Budgets", "Steuern"] as const;
type Tab = (typeof TABS)[number];
const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const thisMonth = () => new Date().toISOString().slice(0, 7);
const today = () => new Date().toISOString().slice(0, 10);

export function Finance() {
  const store = useStore<FinanceData>("finance", EMPTY);
  const { value: data } = store;
  const [tab, setTab] = useState<Tab>("Übersicht");
  // The purchase that was picked in the search; a new object for every pick
  const [found, setFound] = useState<{ title: string; month: string; pick: number }>({ title: "", month: "", pick: 0 });
  useTarget(store.state, (hit) => {
    setTab(hit.kind === "purchase" ? "Käufe" : "Fixkosten");
    const purchase = hit.kind === "purchase" && data.purchases.find((p) => p.id === hit.id);
    if (purchase) setFound((f) => ({ title: purchase.title.trim(), month: purchase.date.slice(0, 7), pick: f.pick + 1 }));
  });
  // Every change also records the net worth of this month
  const update = (change: (d: FinanceData) => FinanceData) => store.update((d) => withSnapshot(change(d), thisMonth()));
  const set = <K extends keyof FinanceData>(k: K) => (v: FinanceData[K]) => update((d) => ({ ...d, [k]: v }));
  const color = (c: string) => categoryColor(data, c);
  const categories = data.categories;
  // Without a tax rate, the shares would have no use
  const taxed = (data.tax?.rate ?? 0) > 0;

  return (
    <div className="canvas fin">
      <div className="console-head">
        <div>
          <h1>Finanzen</h1>
          <p className="sub">Fixkosten, Einnahmen, Vermögen, Käufe, Budgets und Steuern.</p>
        </div>
        <StoreTag store={store} />
      </div>
      <StoreGate store={store}>
        <div className="fin-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => (setTab(t), setFound((f) => ({ title: "", month: "", pick: f.pick })))}>
              {t}
            </button>
          ))}
        </div>

        {tab === "Übersicht" && <Overview data={data} color={color} />}

        {tab === "Fixkosten" && (
          <section className="panel">
            <div className="panel-head">
              <span className="label">Wiederkehrende Ausgaben</span>
              <span className="tag">{eur(fixedPerMonth(data))} pro Monat</span>
            </div>
            <EditTable
              rows={data.recurring}
              onChange={set("recurring")}
              onAdd={() => update((d) => ({ ...d, recurring: [...d.recurring, { id: newId(), name: "", amount: 0, interval: "monthly", category: categories[0] }] }))}
              addLabel="Ausgabe"
              empty="Noch keine Fixkosten, z. B. Miete oder Versicherungen."
              columns={[
                { key: "name", label: "Name", type: "text", width: "2fr" },
                { key: "amount", label: "Betrag €", type: "money" },
                { key: "interval", label: "Intervall", type: "select", options: INTERVALS },
                { key: "category", label: "Kategorie", type: "select", options: categories },
                ...(taxed ? [{ key: "deductible", label: "Absetzbar %", type: "percent" } as const] : []),
              ]}
              extra={(r) => eur(monthly(r.amount, r.interval))}
            />
            <div className="fin-savings">
              <div className="panel-head">
                <span className="label">Sparpläne</span>
                <span className="tag">{eur(savingsPerMonth(data))} pro Monat</span>
              </div>
              <p className="fin-note">Gehen vom monatlichen Budget ab, zählen aber nicht als Ausgabe, sondern fließen in eine Anlage.</p>
              <EditTable
                rows={data.savings ?? []}
                onChange={set("savings")}
                onAdd={() => update((d) => ({ ...d, savings: [...(d.savings ?? []), { id: newId(), name: "", amount: 0, interval: "monthly", asset: "" }] }))}
                addLabel="Sparplan"
                empty="Noch keine Sparpläne, z. B. ein ETF-Sparplan."
                columns={[
                  { key: "name", label: "Name", type: "text", width: "2fr" },
                  { key: "amount", label: "Betrag €", type: "money" },
                  { key: "interval", label: "Intervall", type: "select", options: INTERVALS },
                  { key: "asset", label: "Fließt in", type: "select", options: Object.fromEntries([["", "Keine Anlage"], ...data.assets.map((a) => [a.id, a.name || "Ohne Namen"])]) },
                ]}
                extra={(r) => eur(monthly(r.amount, r.interval))}
              />
            </div>
            <Categories data={data} update={update} />
          </section>
        )}

        {tab === "Einnahmen" && (
          <section className="panel">
            <div className="panel-head">
              <span className="label">Einnahmequellen</span>
              <span className="tag">{eur(incomePerMonth(data))} pro Monat</span>
            </div>
            <EditTable
              rows={data.income}
              onChange={set("income")}
              onAdd={() => update((d) => ({ ...d, income: [...d.income, { id: newId(), name: "", amount: 0, interval: "monthly" }] }))}
              addLabel="Einnahme"
              empty="Noch keine Einnahmen, z. B. Gehalt."
              columns={[
                { key: "name", label: "Quelle", type: "text", width: "2fr" },
                { key: "amount", label: "Betrag €", type: "money" },
                { key: "interval", label: "Intervall", type: "select", options: INTERVALS },
              ]}
              extra={(r) => eur(monthly(r.amount, r.interval))}
            />
          </section>
        )}

        {tab === "Vermögen" && (
          <div className="grid">
            <section className="panel span-12">
              <div className="panel-head">
                <span className="label">Geld und Anlagen</span>
                <span className="tag">Nettovermögen {eur(netWorth(data))}</span>
              </div>
              <EditTable
                rows={data.assets}
                onChange={set("assets")}
                onAdd={() => update((d) => ({ ...d, assets: [...d.assets, { id: newId(), name: "", kind: "konto", value: 0, rate: 0 }] }))}
                addLabel="Konto oder Anlage"
                empty="Noch keine Konten, Wertpapiere oder Immobilien."
                columns={[
                  { key: "name", label: "Name", type: "text", width: "2fr" },
                  { key: "kind", label: "Art", type: "select", options: ASSET_KINDS },
                  { key: "value", label: "Wert €", type: "confirmed", width: "1.4fr" },
                  { key: "rate", label: "Zins % p. a.", type: "percent" },
                ]}
                onConfirm={(row, _, value) => update((d) => ({ ...d, assets: d.assets.map((a) => (a.id === row.id ? confirmValue(a, value, today()) : a)) }))}
              />
            </section>
            <section className="panel span-12">
              <div className="panel-head">
                <span className="label">Besitz</span>
              </div>
              <EditTable
                rows={data.possessions}
                onChange={set("possessions")}
                onAdd={() => update((d) => ({ ...d, possessions: [...d.possessions, { id: newId(), name: "", value: 0 }] }))}
                addLabel="Gegenstand"
                empty="Noch kein Besitz, z. B. Auto, Möbel oder PC."
                columns={[
                  { key: "name", label: "Gegenstand", type: "text", width: "2fr" },
                  { key: "value", label: "Zeitwert €", type: "confirmed", width: "1.4fr" },
                ]}
                onConfirm={(row, _, value) => update((d) => ({ ...d, possessions: d.possessions.map((p) => (p.id === row.id ? confirmValue(p, value, today()) : p)) }))}
              />
            </section>
          </div>
        )}

        {tab === "Käufe" && <Purchases key={found.pick} found={found} data={data} set={set("purchases")} update={update} />}

        {tab === "Budgets" && <Budgets data={data} update={update} set={set("budgets")} />}

        {tab === "Steuern" && <Tax data={data} year={today().slice(0, 4)} onProfile={set("tax")} />}
      </StoreGate>
    </div>
  );
}

type Update = (change: (d: FinanceData) => FinanceData) => void;

function Overview({ data, color }: { data: FinanceData; color: (c: string) => string }) {
  const month = thisMonth();
  const parts = spendingParts(data, month);
  const income = incomePerMonth(data);
  const left = leftIn(data, month);
  const flow = useMemo(() => moneyFlow(data, month), [data, month]);
  const [detail, setDetail] = useState(false);
  const ahead = useMemo(() => forecast(data, month, 10), [data, month]);
  const proj = ahead.values;
  return (
    <div className="grid">
      <section className="panel span-12">
        <dl className="fin-kpis">
          <div><dt>Einnahmen / Monat</dt><dd>{eur(income)}</dd></div>
          <div><dt>Fixkosten / Monat</dt><dd>{eur(fixedPerMonth(data))}</dd></div>
          <div><dt>Sparpläne / Monat</dt><dd>{eur(savingsPerMonth(data))}</dd></div>
          <div><dt>Käufe diesen Monat</dt><dd>{eur(purchasesIn(data, month))}</dd></div>
          <div><dt>Übrig diesen Monat</dt><dd className={left < 0 ? "neg" : ""}>{eur(left)}</dd></div>
          <div><dt>Nettovermögen</dt><dd>{eur(netWorth(data))}</dd></div>
        </dl>
      </section>
      <section className="panel span-5">
        <div className="panel-head"><span className="label">Ausgaben nach Kategorie</span></div>
        {parts.length ? (
          <div className="fin-ring">
            <Ring data={parts} />
            <ul>
              {parts.map((p) => (
                <li key={p.name}><i style={{ background: p.color }} />{p.name}<span>{eur(p.value)}</span></li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="fin-empty">Noch keine Ausgaben in diesem Monat.</p>
        )}
      </section>
      <section className={`panel ${detail ? "span-12" : "span-7"}`}>
        <div className="panel-head">
          <span className="label">Geldfluss diesen Monat</span>
          <div className="fin-tabs fin-tabs--small" role="group" aria-label="Detailgrad">
            <button type="button" className={detail ? "" : "on"} aria-pressed={!detail} onClick={() => setDetail(false)}>Kategorien</button>
            <button type="button" className={detail ? "on" : ""} aria-pressed={detail} onClick={() => setDetail(true)}>Einzelposten</button>
          </div>
        </div>
        <Sankey flow={flow} color={color} detail={detail} />
      </section>
      <section className="panel span-12">
        <div className="panel-head">
          <span className="label">Nettovermögen</span>
          <span className="tag">in 10 Jahren etwa {eur(proj[10])}</span>
        </div>
        <WorthChart history={worthHistory(data, month)} projection={proj} />
        <p className="fin-note">
          Durchgezogen: bestätigte Werte am Monatsende. Gestrichelt:{" "}
          {ahead.basis === "trend"
            ? `Fortsetzung des bisherigen Anstiegs aus ${ahead.months} Monaten, ohne Annahmen über Zinsen oder Käufe.`
            : `vorläufige Schätzung aus den Zinssätzen und Sparplänen, bis ${TREND_MONTHS} Monate Verlauf vorliegen.`}
        </p>
      </section>
      {data.budgets.length > 0 && <BudgetBars data={data} />}
    </div>
  );
}

function Purchases({ found, data, set, update }: { found: { title: string; month: string }; data: FinanceData; set: (v: FinanceData["purchases"]) => void; update: Update }) {
  const [month, setMonth] = useState(found.month);
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState(found.title);
  const shown = data.purchases
    .filter((p) => (!month || p.date.startsWith(month)) && (!category || p.category === category) && (!query || p.title.toLowerCase().includes(query.toLowerCase())))
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <section className="panel">
      <div className="panel-head">
        <span className="label">Käufe</span>
        <span className="tag">{shown.length} · {eur(shown.reduce((s, p) => s + p.amount, 0))}</span>
      </div>
      <div className="fin-filter">
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Monat" />
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Kategorie">
          <option value="">Alle Kategorien</option>
          {data.categories.map((c) => <option key={c}>{c}</option>)}
        </select>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Suchen" aria-label="Suchen" />
      </div>
      <EditTable
        rows={shown}
        onChange={(rows) => set([...data.purchases.filter((p) => !shown.some((s) => s.id === p.id)), ...rows])}
        onAdd={() => update((d) => ({ ...d, purchases: [...d.purchases, { id: newId(), date: today(), title: "", amount: 0, category: category || d.categories[0] }] }))}
        addLabel="Kauf"
        empty={data.purchases.length ? "Keine Käufe für diesen Filter." : "Noch keine Käufe erfasst."}
        columns={[
          { key: "date", label: "Datum", type: "date", width: "150px" },
          { key: "title", label: "Was", type: "text", width: "2fr" },
          { key: "amount", label: "Betrag €", type: "money" },
          { key: "category", label: "Kategorie", type: "select", options: data.categories },
          ...((data.tax?.rate ?? 0) > 0 ? [{ key: "deductible", label: "Absetzbar %", type: "percent" } as const] : []),
          { key: "note", label: "Notiz", type: "text" },
        ]}
      />
    </section>
  );
}

function Budgets({ data, update, set }: { data: FinanceData; update: Update; set: (v: FinanceData["budgets"]) => void }) {
  const change = (id: string, patch: Partial<FinanceData["budgets"][number]>) => set(data.budgets.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  return (
    <div className="grid">
      <section className="panel span-12">
        <div className="panel-head">
          <span className="label">Budgets pro Monat</span>
          <button className="btn btn--quiet" type="button" onClick={() => update((d) => ({ ...d, budgets: [...d.budgets, { id: newId(), name: "Neues Budget", limit: 0, categories: [] }] }))}>
            + Budget
          </button>
        </div>
        {data.budgets.length === 0 && <p className="fin-empty">Ein Budget fasst Kategorien zusammen und setzt ihnen eine Grenze pro Monat.</p>}
        <ul className="fin-budgets">
          {data.budgets.map((b) => (
            <li key={b.id}>
              <div className="fin-budget-head">
                <input value={b.name} onChange={(e) => change(b.id, { name: e.target.value })} aria-label="Name des Budgets" />
                <input key={`${b.id}-${b.limit}`} className="num" defaultValue={b.limit ? b.limit.toLocaleString("de-DE") : ""} placeholder="0" onFocus={(e) => e.target.select()} inputMode="decimal" aria-label="Grenze pro Monat in Euro" onBlur={(e) => change(b.id, { limit: parseAmount(e.target.value) ?? 0 })} />
                <span>€ / Monat</span>
                <button className="icon-btn" type="button" aria-label={`${b.name} löschen`} onClick={() => set(data.budgets.filter((x) => x.id !== b.id))}>×</button>
              </div>
              <div className="fin-chips">
                {data.categories.map((c) => (
                  <label key={c} className={b.categories.includes(c) ? "on" : ""}>
                    <input type="checkbox" checked={b.categories.includes(c)} onChange={(e) => change(b.id, { categories: e.target.checked ? [...b.categories, c] : b.categories.filter((x) => x !== c) })} />
                    {c}
                  </label>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </section>
      {data.budgets.length > 0 && <BudgetBars data={data} />}
    </div>
  );
}

function BudgetBars({ data }: { data: FinanceData }) {
  return (
    <section className="panel span-12">
      <div className="panel-head"><span className="label">Budgets diesen Monat</span></div>
      <ul className="fin-bars">
        {budgetUse(data, thisMonth()).map(({ budget, used, share }) => (
          <li key={budget.id}>
            <span>{budget.name}</span>
            <span className="fin-bar"><i className={share > 1 ? "over" : share > 0.85 ? "near" : ""} style={{ width: `${Math.min(100, share * 100)}%` }} /></span>
            <span className="num">{eur(used)} / {eur(budget.limit)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Categories({ data, update }: { data: FinanceData; update: Update }) {
  const [name, setName] = useState("");
  const used = (c: string) => data.recurring.some((r) => r.category === c) || data.purchases.some((p) => p.category === c);
  return (
    <div className="fin-cats">
      <span className="label">Kategorien</span>
      <div className="fin-chips">
        {data.categories.map((c) => (
          <span key={c} className="on">
            {c}
            {!used(c) && data.categories.length > 1 && (
              <button type="button" aria-label={`${c} entfernen`} onClick={() => update((d) => ({ ...d, categories: d.categories.filter((x) => x !== c), budgets: d.budgets.map((b) => ({ ...b, categories: b.categories.filter((x) => x !== c) })) }))}>×</button>
            )}
          </span>
        ))}
        <form onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (n && !data.categories.includes(n)) update((d) => ({ ...d, categories: [...d.categories, n] })); setName(""); }}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Neue Kategorie" aria-label="Neue Kategorie" />
        </form>
      </div>
    </div>
  );
}
