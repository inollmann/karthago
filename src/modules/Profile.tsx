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
        {/* The login exists only in the server of the container image, not in the dev server */}
        {import.meta.env.PROD && (
          <section className="panel span-12">
            <div className="panel-head">
              <span className="label">Sitzung</span>
            </div>
            <form className="row-item" method="post" action={`${import.meta.env.BASE_URL}auth/logout`}>
              <span className="chip">Gerät</span>
              <span className="title">Angemeldet</span>
              <button className="btn" type="submit">
                Abmelden
              </button>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}
