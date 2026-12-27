/* The tab "Steuern": the profile, the calculator and everything marked as deductible. */
import { useState } from "react";
import { INTERVALS, monthly, parseAmount, type FinanceData, type Interval } from "@/finance/model";
import { NO_PROFILE, deductible, deductionsIn, commute, effectiveRate, homeOffice, taxSaved, unusedAllowance, workExpenses, type TaxProfile } from "@/finance/tax";

const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const num = (n: number) => n.toLocaleString("de-DE", { maximumFractionDigits: 2 });
const PERIOD: Record<Interval | "once", string> = { weekly: "pro Woche", monthly: "pro Monat", quarterly: "pro Quartal", yearly: "pro Jahr", once: "einmalig" };

export function Tax({ data, year, onProfile }: { data: FinanceData; year: string; onProfile: (p: TaxProfile) => void }) {
  const profile = { ...NO_PROFILE, ...data.tax };
  const entries = deductionsIn(data, year);
  const listed = entries.reduce((s, e) => s + e.amount, 0);
  const employee = profile.employment === "employee";
  const other = workExpenses(profile);
  const saved = taxSaved(profile, other, listed);
  const possible = listed * effectiveRate(profile);
  return (
    <div className="grid">
      <Calculator profile={profile} expenses={other + listed} />
      <Profile profile={profile} onChange={onProfile} />
      <section className="panel span-12">
        <div className="panel-head">
          <span className="label">Absetzbar {year}</span>
          <span className="tag">{eur(listed)}</span>
        </div>
        {entries.length === 0 ? (
          <p className="fin-empty">
            {profile.rate > 0
              ? "Noch nichts markiert. Trag bei Fixkosten oder Käufen in der Spalte „Absetzbar %“ den beruflichen Anteil ein."
              : "Sobald oben ein Grenzsteuersatz steht, haben Fixkosten und Käufe eine Spalte „Absetzbar %“."}
          </p>
        ) : (
          <>
            <ul className="fin-deductions">
              {entries.map((e) => (
                <li key={e.id}>
                  <span>{e.name}</span>
                  <span className="sub">{num(e.percent)} % von {eur(e.perYear)}</span>
                  <span className="num">{eur(e.amount)}</span>
                </li>
              ))}
            </ul>
            <dl className="fin-kpis">
              {employee && <div><dt>Werbungskosten aus dem Profil</dt><dd>{eur(other)}</dd></div>}
              {employee && <div><dt>Pauschbetrag</dt><dd>{eur(profile.allowance)}</dd></div>}
              <div><dt>Ersparnis durch diese Posten</dt><dd>{profile.rate > 0 ? eur(saved) : "–"}</dd></div>
              {possible - saved > 0.005 && <div className="theory"><dt>Wenn der Pauschbetrag schon überschritten wäre</dt><dd>{eur(possible)}</dd></div>}
            </dl>
            <p className="fin-note">Fixkosten zählen mit zwölf Monaten, Käufe nach ihrem Datum.</p>
          </>
        )}
      </section>
    </div>
  );
}

function Calculator({ profile, expenses }: { profile: TaxProfile; expenses: number }) {
  const [price, setPrice] = useState("");
  const [period, setPeriod] = useState<Interval | "once">("monthly");
  const [percent, setPercent] = useState("100");
  const amount = Math.max(0, parseAmount(price) ?? 0);
  const perYear = period === "once" ? amount : monthly(amount, period) * 12;
  const part = deductible(perYear, parseAmount(percent) ?? 0);
  const saved = taxSaved(profile, expenses, part);
  const realCost = (saving: number) => (perYear > 0 ? amount * (1 - saving / perYear) : 0);
  // The same if other expenses already exceeded the allowance
  const possible = part * effectiveRate(profile);
  const missing = unusedAllowance(profile, expenses);
  return (
    <section className="panel span-7">
      <div className="panel-head">
        <span className="label">Was kostet es wirklich?</span>
      </div>
      <form className="cal-form" onSubmit={(e) => e.preventDefault()}>
        <div className="cal-two">
          <label>
            Preis €
            <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="0,00" />
          </label>
          <label>
            Zahlung
            <select value={period} onChange={(e) => setPeriod(e.target.value as Interval | "once")}>
              {Object.entries({ ...INTERVALS, once: "Einmalig" }).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </div>
        <label>
          Absetzbarer Anteil %
          <input value={percent} onChange={(e) => setPercent(e.target.value)} inputMode="decimal" placeholder="0" />
        </label>
      </form>
      {profile.rate <= 0 ? (
        <p className="fin-empty">Trag im Steuerprofil deinen Grenzsteuersatz ein, dann erscheint hier das Ergebnis.</p>
      ) : (
        <div role="status">
          <dl className="fin-kpis">
            <div><dt>Echte Kosten {PERIOD[period]}</dt><dd>{eur(realCost(saved))}</dd></div>
            <div><dt>Ersparnis {period === "once" ? "einmalig" : "pro Jahr"}</dt><dd>{eur(saved)}</dd></div>
          </dl>
          {part > 0 && missing > 0 && (
            <>
              <p className="fin-note fin-warn">
                {saved > 0
                  ? `Nur teilweise wirksam: ${eur(missing)} füllen zuerst den Pauschbetrag auf.`
                  : `Ohne Wirkung: Bis zum Pauschbetrag fehlen noch ${eur(missing)} Werbungskosten, den Pauschbetrag bekommst du ohnehin.`}
              </p>
              <p className="fin-theory-head">Wenn der Pauschbetrag schon überschritten wäre</p>
              <dl className="fin-kpis theory">
                <div><dt>Echte Kosten {PERIOD[period]}</dt><dd>{eur(realCost(possible))}</dd></div>
                <div><dt>Ersparnis {period === "once" ? "einmalig" : "pro Jahr"}</dt><dd>{eur(possible)}</dd></div>
              </dl>
            </>
          )}
          {part > 0 && missing === 0 && profile.employment === "employee" && <p className="fin-note">Dein Pauschbetrag ist bereits überschritten, die Ersparnis gilt voll.</p>}
          <p className="fin-note">
            Gerechnet zusätzlich zu allem, was schon als absetzbar eingetragen ist.
            {period === "once" && " Teure Anschaffungen müssen oft über mehrere Jahre abgeschrieben werden, die Ersparnis verteilt sich dann."}
          </p>
        </div>
      )}
    </section>
  );
}

function Profile({ profile, onChange }: { profile: TaxProfile; onChange: (p: TaxProfile) => void }) {
  const set = (patch: Partial<TaxProfile>) => onChange({ ...profile, ...patch });
  const amount = (key: "rate" | "allowance" | "homeDays" | "officeDays" | "distance" | "other", label: string, max = Infinity) => (
    <label>
      {label}
      <input
        key={profile[key]}
        defaultValue={profile[key] ? num(profile[key]) : ""}
        placeholder="0"
        inputMode="decimal"
        onFocus={(e) => e.target.select()}
        onBlur={(e) => {
          const value = Math.min(max, Math.max(0, parseAmount(e.target.value) ?? 0));
          e.target.value = value ? num(value) : "";
          if (value !== profile[key]) set({ [key]: value });
        }}
      />
    </label>
  );
  return (
    <section className="panel span-5">
      <div className="panel-head">
        <span className="label">Steuerprofil</span>
        {profile.rate > 0 && <span className="tag">wirksam {num(effectiveRate(profile) * 100)} %</span>}
      </div>
      <form className="cal-form" onSubmit={(e) => e.preventDefault()}>
        <label>
          Beschäftigung
          <select value={profile.employment} onChange={(e) => set({ employment: e.target.value as TaxProfile["employment"] })}>
            <option value="employee">Angestellt</option>
            <option value="self">Selbstständig</option>
          </select>
        </label>
        <div className="cal-two">
          {amount("rate", "Grenzsteuersatz %", 60)}
          <label>
            Kirchensteuer
            <select value={profile.church} onChange={(e) => set({ church: Number(e.target.value) as TaxProfile["church"] })}>
              <option value={0}>Keine</option>
              <option value={8}>8 %</option>
              <option value={9}>9 %</option>
            </select>
          </label>
        </div>
        {profile.employment === "employee" && (
          <>
            <div className="cal-two">
              {amount("homeDays", "Homeoffice-Tage / Jahr", 366)}
              {amount("officeDays", "Bürotage / Jahr", 366)}
            </div>
            <div className="cal-two">
              {amount("distance", "Arbeitsweg km (einfach)")}
              {amount("other", "Weitere Kosten € / Jahr")}
            </div>
            {amount("allowance", "Pauschbetrag € / Jahr")}
            <p className="fin-note">
              Homeoffice {eur(homeOffice(profile))} + Arbeitsweg {eur(commute(profile))} + Weitere {eur(profile.other)} = <strong>{eur(workExpenses(profile))}</strong>
            </p>
          </>
        )}
      </form>
      <p className="fin-note">
        Der Grenzsteuersatz gilt für den letzten verdienten Euro und ist höher als der Durchschnitt.{" "}
        {profile.employment === "employee"
          ? "Gerechnet wird mit 6 € pro Homeoffice-Tag (höchstens 210 Tage) und 0,38 € pro Kilometer und Bürotag, Stand 2026. Weitere Kosten sind z. B. Fortbildungen, soweit sie nicht schon im Planer stehen."
          : "Wer Vorsteuer abzieht, trägt Preise ohne Umsatzsteuer ein."}{" "}
        Alle Werte sind Schätzungen und keine Steuerberatung.
      </p>
    </section>
  );
}
