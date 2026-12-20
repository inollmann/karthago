/*
 * One JSON document per module, kept by the server (server/store.mjs).
 * Changes are saved shortly after the last edit.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export type SaveState = "laden" | "bereit" | "speichert" | "gespeichert" | "fehler";

const url = (name: string) => `${import.meta.env.BASE_URL}api/store/${name}`;

export function useStore<T>(name: string, empty: T) {
  const [value, setValue] = useState<T>(empty);
  const [state, setState] = useState<SaveState>("laden");
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef(value);

  useEffect(() => {
    let live = true;
    fetch(url(name), { cache: "no-store" })
      .then(async (res) => {
        if (!live) return;
        if (res.status === 404) return setState("bereit");
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as T;
        latest.current = data;
        setValue(data);
        setState("bereit");
      })
      .catch(() => live && setState("fehler"));
    return () => {
      live = false;
    };
  }, [name]);

  const save = useCallback(() => {
    setState("speichert");
    fetch(url(name), { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(latest.current) })
      .then((res) => setState(res.ok ? "gespeichert" : "fehler"))
      .catch(() => setState("fehler"));
  }, [name]);

  const update = useCallback(
    (change: (old: T) => T) => {
      latest.current = change(latest.current);
      setValue(latest.current);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(save, 400);
    },
    [save],
  );

  return { value, update, state };
}

export const SAVE_LABEL: Record<SaveState, string> = {
  laden: "Lädt …",
  bereit: "Bereit",
  speichert: "Speichert …",
  gespeichert: "Gespeichert",
  fehler: "Nicht gespeichert",
};
