import type { ReactNode } from "react";
import type { Store } from "@/data/store";
import type { SaveState } from "@/data/document";

const LABEL: Record<SaveState, string> = {
  laden: "Lädt …",
  ungeladen: "Nicht geladen",
  bereit: "Bereit",
  speichert: "Speichert …",
  gespeichert: "Gespeichert",
  fehler: "Nicht gespeichert",
};
type Props = { store: Pick<Store<unknown>, "state" | "signedOut"> & { retry: () => void } };

/** The state of saving, for the head of a module */
export function StoreTag({ store: { state } }: Props) {
  return (
    <span className={`tag${state === "fehler" || state === "ungeladen" ? " tag--error" : ""}`} role="status">
      {LABEL[state]}
    </span>
  );
}

/** Around everything that shows or edits the data: usable only once it is loaded. */
export function StoreGate({ store: { state, signedOut, retry }, children }: Props & { children: ReactNode }) {
  if (state === "ungeladen")
    return (
      <section className="panel store-note" role="alert">
        <p>
          {signedOut
            ? "Du bist abgemeldet. Melde dich an, um deine Daten zu sehen."
            : "Deine Daten konnten nicht geladen werden. Damit nichts überschrieben wird, lässt sich hier gerade nichts bearbeiten."}
        </p>
        <button className="btn btn--primary" type="button" onClick={signedOut ? () => window.location.reload() : retry}>
          {signedOut ? "Anmelden" : "Erneut laden"}
        </button>
      </section>
    );
  return (
    <>
      {state === "fehler" && (
        <section className="panel store-note" role="alert">
          <p>
            {signedOut
              ? "Du bist abgemeldet, deshalb sind die letzten Änderungen noch nicht gespeichert. Lass diese Seite offen und melde dich in einem neuen Tab an."
              : "Die letzten Änderungen sind noch nicht gespeichert. Karthago versucht es weiter, lass diese Seite so lange offen."}
          </p>
          {signedOut && (
            <a className="btn btn--primary" href={import.meta.env.BASE_URL} target="_blank" rel="noreferrer">
              Anmelden
            </a>
          )}
          <button className="btn" type="button" onClick={retry}>
            Jetzt speichern
          </button>
        </section>
      )}
      <div inert={state === "laden"}>{children}</div>
    </>
  );
}
