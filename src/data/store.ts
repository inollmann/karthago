/*
 * One JSON document per module, kept by the server (server/store.mjs).
 * Changes are saved shortly after the last edit; see document.ts for the rules.
 */
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { StoredDocument, type SaveState } from "@/data/document";

/** Documents in use, and those left with edits that are not saved yet */
const documents = new Map<string, StoredDocument<unknown>>();

const retryAll = () => documents.forEach((d) => d.retry());
window.addEventListener("online", retryAll);
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && retryAll());

function documentFor<T>(name: string, empty: T) {
  const known = documents.get(name) as StoredDocument<T> | undefined;
  return known?.unsaved ? known : new StoredDocument(`${import.meta.env.BASE_URL}api/store/${name}`, empty);
}

export function useStore<T>(name: string, empty: T) {
  // `empty` only counts for the first render of a document
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const doc = useMemo(() => documentFor(name, empty), [name]);
  const { value, state, expired } = useSyncExternalStore(doc.subscribe, doc.snapshot);

  useEffect(() => {
    documents.set(name, doc as StoredDocument<unknown>);
    void doc.load();
    return () => {
      // Do not wait for the timer: the module may be opened again right away
      void doc.save();
      if (!doc.unsaved) documents.delete(name);
    };
  }, [name, doc]);

  return { value, state, expired, update: doc.update, retry: doc.retry };
}

export const SAVE_LABEL: Record<SaveState, string> = {
  laden: "Lädt …",
  ladefehler: "Nicht geladen",
  bereit: "Bereit",
  speichert: "Speichert …",
  gespeichert: "Gespeichert",
  speicherfehler: "Nicht gespeichert",
};
