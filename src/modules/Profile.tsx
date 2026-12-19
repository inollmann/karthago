export function Profile() {
  return (
    <div className="canvas">
      <div className="console-head">
        <div>
          <h1>Profil</h1>
          <p className="sub">Einzelner Nutzer. Multi-User und das Zusammenführen mehrerer Finanzpläne sind für spätere Schritte eingeplant.</p>
        </div>
      </div>
      <div className="grid">
        <section className="panel span-12">
          <div className="panel-head">
            <span className="label">Nutzer</span>
            <span className="tag">Single-User</span>
          </div>
          <div className="row-item">
            <span className="chip">Name</span>
            <span className="title">Ivo</span>
            <span />
          </div>
          <div className="row-item">
            <span className="chip">Rolle</span>
            <span className="title">Eigentümer</span>
            <span className="amount">alle Rechte</span>
          </div>
          <div className="row-item">
            <span className="chip">Haushalt</span>
            <span className="title">einer</span>
            <span className="amount">später erweiterbar</span>
          </div>
        </section>
      </div>
    </div>
  );
}
