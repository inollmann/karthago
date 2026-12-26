/* What a module shows about loading and saving its document (data/store.ts). */
import type { ReactNode } from "react";
import { RotateCw } from "lucide-react";
import type { SaveState } from "@/data/document";
import { SAVE_LABEL } from "@/data/store";

type Status = { state: SaveState; expired: boolean; retry: () => void };

export function SaveTag({ state }: { state: SaveState }) {
  const failed = state === "ladefehler" || state === "speicherfehler";
  return (
    <span className={`tag${failed ? " tag--error" : ""}`} role="status">
      {SAVE_LABEL[state]}
    </span>
  );
}

/**
 * The content of a module: locked while loading, and left out after a failed
 * load, because empty lists would look as if the data were gone.
 */
export function StoreGate({ store, children }: { store: Status; children: ReactNode }) {
  if (store.state === "ladefehler") return <Notice store={store} />;
  return (
    <>
      {store.state === "speicherfehler" && <Notice store={store} />}
      <fieldset className="store-gate" disabled={store.state === "laden"}>
        {children}
      </fieldset>
    </>
  );
}

function Notice({ store }: { store: Status }) {
  const load = store.state === "ladefehler";
  return (
    <section className="panel store-notice" role="alert">
      <div>
        <strong>{load ? "Die Daten konnten nicht geladen werden." : "Die letzten Änderungen sind noch nicht gespeichert."}</strong>
        <p>
          {store.expired
            ? "Die Sitzung ist abgelaufen. Bitte in einem neuen Tab anmelden und hierher zurückkehren."
            : load
              ? "Bearbeiten ist erst möglich, wenn die gespeicherten Daten geladen sind."
              : "Sie bleiben erhalten, solange diese Seite geöffnet ist."}
        </p>
      </div>
      <div className="store-notice__actions">
        {store.expired && (
          <a className="btn" href={import.meta.env.BASE_URL} target="_blank" rel="noreferrer">
            Anmelden
          </a>
        )}
        <button className="btn btn--primary" type="button" onClick={store.retry}>
          <RotateCw size={16} /> Erneut versuchen
        </button>
      </div>
    </section>
  );
}
