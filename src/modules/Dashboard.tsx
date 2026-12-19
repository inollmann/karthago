import {
  balanceTrend,
  spendByCategory,
  nextAppointments,
  openWishes,
  recentPurchases,
  moodToday,
  moodMonth,
  moodAvgMonth,
  week,
} from "@/data/synthetic";
import { TrendCurve, Ring, Meter, MoodStrip } from "@/components/Charts";
import { ArrowUpRight, ArrowDownRight, Minus } from "@/components/icons";

const eur = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });

export function Dashboard() {
  const balance = balanceTrend[balanceTrend.length - 1];
  const prev = balanceTrend[balanceTrend.length - 2];
  const deltaPct = ((balance - prev) / prev) * 100;

  return (
    <div className="canvas">
      <div className="console-head">
        <div>
          <h1>Konsole</h1>
          <p className="sub">
            Ein Ort für alle Haushalts-Loops — Finanzen, Termine, Wünsche und Stimmung.
            Das aktive Signal steht im Fokus, der Rest liegt im Halbdunkel.
          </p>
          <div className="statusline">
            <span className="dot" /> System nominal · alle Loops verbunden
            <span className="chip" style={{ marginLeft: 10 }}>Demo-Daten</span>
          </div>
        </div>
        <div className="clock">
          <div className="t">14:08</div>
          <div className="d">Mi · KW 33</div>
        </div>
      </div>

      <div className="grid">
        {/* Fokus-Loop: Finanzhaushalt */}
        <section className="panel panel--focus span-7 row-2 readout">
          <div className="panel-head">
            <span className="label">Finanzhaushalt · laufender Monat</span>
            <span className="tag">Fokus-Loop</span>
          </div>
          <div>
            <span className="value">{eur.format(balance)}</span>
            <span className="unit"> €</span>
            <div className={`delta ${deltaPct > 0 ? "up" : deltaPct < 0 ? "down" : "flat"}`}>
              {deltaPct > 0 ? <ArrowUpRight size={14} /> : deltaPct < 0 ? <ArrowDownRight size={14} /> : <Minus size={14} />}
              {deltaPct > 0 ? "+" : ""}{deltaPct.toFixed(1)} % zum Vormonat
            </div>
          </div>
          <TrendCurve data={balanceTrend} />
          <div className="ring-wrap">
            <Ring data={spendByCategory} />
            <div className="ring-legend">
              {spendByCategory.map((c) => (
                <div className="legend-row" key={c.name}>
                  <span className="sw" style={{ background: c.color }} />
                  <span>{c.name}</span>
                  <span className="v">{eur.format(c.value)} €</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Mood */}
        <section className="panel span-5">
          <div className="panel-head">
            <span className="label">Mood · heute</span>
            <span className="tag">Ø Monat {moodAvgMonth}</span>
          </div>
          <Meter value={moodToday} />
          <MoodStrip values={moodMonth} />
        </section>

        {/* Wünsche */}
        <section className="panel span-5">
          <div className="panel-head">
            <span className="label">Offene Wünsche</span>
            <span className="tag">{openWishes.length}</span>
          </div>
          <div className="list-rows">
            {openWishes.map((w) => (
              <div className="row-item" key={w.name}>
                <span className="chip">{w.tag}</span>
                <span>
                  <span className="title">{w.name}</span>
                  <span className="sub"> · {w.opt}</span>
                </span>
                <span className="amount">{w.price ?? "—"}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Woche */}
        <section className="panel span-8">
          <div className="panel-head">
            <span className="label">Kalender · diese Woche</span>
            <span className="tag">4 Termine</span>
          </div>
          <div className="week">
            {week.map((d) => (
              <div className={`day ${d.today ? "today" : ""}`} key={d.dt}>
                <div className="dn">{d.dn}</div>
                <div className="dt">{d.dt}</div>
                {d.events.map((e, i) => (
                  <div className={`ev ${e.alt ? "alt" : ""}`} key={i}>
                    {e.label}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>

        {/* Letzte Käufe */}
        <section className="panel span-4">
          <div className="panel-head">
            <span className="label">Letzte Käufe</span>
            <span className="tag">historisch</span>
          </div>
          <div className="list-rows">
            {recentPurchases.map((p, i) => (
              <div className="row-item" key={i}>
                <span className="when">{p.date}</span>
                <span>
                  <span className="title">{p.title}</span>
                  <span className="sub"> · {p.cat}</span>
                </span>
                <span className="amount neg">{p.amount.toFixed(2)} €</span>
              </div>
            ))}
          </div>
        </section>

        {/* Nächste Termine */}
        <section className="panel span-12">
          <div className="panel-head">
            <span className="label">Nächste Termine & Erinnerungen</span>
            <span className="tag">{nextAppointments.length}</span>
          </div>
          <div className="list-rows">
            {nextAppointments.map((a) => (
              <div className="row-item" key={a.title}>
                <span className="when">{a.time}</span>
                <span>
                  <span className="title">{a.title}</span>
                  <span className="sub"> · {a.sub}</span>
                </span>
                {a.tag ? <span className="chip accent">{a.tag}</span> : <span />}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
