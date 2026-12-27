/*
 * One JSON document per module, kept by the server (server/store.mjs).
 * Changes are saved shortly after the last edit; see document.ts for how
 * they are kept safe.
 */
import { useEffect, useSyncExternalStore } from "react";
import { StoredDocument, type SaveState } from "@/data/document";

// They outlive their page, so changes are still saved after leaving a module
const documents = new Map<string, StoredDocument<unknown>>();

export type Store<T> = { value: T; state: SaveState; signedOut: boolean; update: (change: (old: T) => T) => void; /** Saves open changes or loads again; ends when that was tried */ retry: () => Promise<void> };

export function useStore<T>(name: string, empty: T): Store<T> {
  if (!documents.has(name)) documents.set(name, new StoredDocument<unknown>(`${import.meta.env.BASE_URL}api/store/${name}`, empty));
  const doc = documents.get(name) as unknown as StoredDocument<T>;
  const snapshot = useSyncExternalStore(doc.subscribe, doc.snapshot);
  useEffect(() => void doc.resume(), [doc]);
  return { ...snapshot, update: doc.update, retry: doc.resume };
}

const all = (run: (doc: StoredDocument<unknown>) => void) => documents.forEach(run);
window.addEventListener("online", () => all((d) => d.resume()));
// Phones may end the app at any time once it is in the background
document.addEventListener("visibilitychange", () => all((d) => (document.visibilityState === "visible" ? d.resume() : d.unsaved && d.save())));
window.addEventListener("pagehide", () => all((d) => d.unsaved && d.save()));
window.addEventListener("beforeunload", (e) => {
  if ([...documents.values()].some((d) => d.unsaved)) e.preventDefault();
});
