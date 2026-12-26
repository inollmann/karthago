/*
 * A JSON document on the server with its local edits. Without React, so that
 * the rules can be tested:
 *
 * - A document that was never loaded is never edited nor saved. Otherwise
 *   "empty + one change" would replace the real data.
 * - 404 means that there is no document yet; it counts as loaded.
 * - After a failed save the edits stay and are saved with the next attempt.
 */

export type SaveState = "laden" | "ladefehler" | "bereit" | "speichert" | "gespeichert" | "speicherfehler";

export type Snapshot<T> = {
  value: T;
  state: SaveState;
  /** The last request was refused because the session has ended */
  expired: boolean;
};

export class StoredDocument<T> {
  private current: Snapshot<T>;
  private listeners = new Set<() => void>();
  private url: string;
  private delay: number;
  private loaded = false;
  private loading = false;
  private saving = false;
  /** Edits that are not part of a successful or running save */
  private dirty = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(url: string, empty: T, delay = 400) {
    this.url = url;
    this.delay = delay;
    this.current = { value: empty, state: "laden", expired: false };
  }

  snapshot = () => this.current;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** Edits exist that the server has not confirmed */
  get unsaved() {
    return this.dirty || this.saving;
  }

  /** Loads the document once; does nothing when it is loaded or loading. */
  load = async () => {
    if (this.loaded || this.loading) return;
    this.loading = true;
    this.set({ state: "laden" });
    let status = 0;
    try {
      const res = await fetch(this.url, { cache: "no-store" });
      status = res.status;
      if (!res.ok && status !== 404) throw new Error(String(status));
      const value = status === 404 ? this.current.value : ((await res.json()) as T);
      this.loaded = true;
      this.set({ value, state: "bereit", expired: false });
    } catch {
      this.set({ state: "ladefehler", expired: status === 401 });
    } finally {
      this.loading = false;
    }
  };

  /** Changes the document and saves it shortly after; ignored until it is loaded. */
  update = (change: (old: T) => T) => {
    if (!this.loaded) return;
    this.dirty = true;
    this.set({ value: change(this.current.value) });
    clearTimeout(this.timer);
    this.timer = setTimeout(this.save, this.delay);
  };

  /** Saves open edits now. One request at a time, so that an older one cannot win. */
  save = async () => {
    clearTimeout(this.timer);
    if (!this.loaded || !this.dirty || this.saving) return;
    this.saving = true;
    this.dirty = false;
    this.set({ state: "speichert" });
    let status = 0;
    let ok = false;
    try {
      const res = await fetch(this.url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(this.current.value) });
      ({ status, ok } = res);
    } catch {
      // Network error: handled like a refusal below
    }
    this.saving = false;
    if (!ok) {
      this.dirty = true;
      this.set({ state: "speicherfehler", expired: status === 401 });
    } else if (this.dirty) {
      // Edited while saving
      await this.save();
    } else this.set({ state: "gespeichert", expired: false });
  };

  /** Repeats what failed last. */
  retry = () => {
    if (this.current.state === "ladefehler") void this.load();
    if (this.current.state === "speicherfehler") void this.save();
  };

  private set(patch: Partial<Snapshot<T>>) {
    this.current = { ...this.current, ...patch };
    this.listeners.forEach((l) => l());
  }
}
