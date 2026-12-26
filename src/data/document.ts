/*
 * One JSON document on the server (server/store.mjs), edited in the browser.
 *
 * Three rules keep the saved data safe:
 * - Nothing can be edited, and so nothing saved, before the document was loaded.
 * - A save names the version it is based on. When another device was faster,
 *   the server refuses, and the open changes are applied to the newer version.
 * - Changes stay open until the server has confirmed them.
 */
export type SaveState = "laden" | "ungeladen" | "bereit" | "speichert" | "gespeichert" | "fehler";
export type Snapshot<T> = { value: T; state: SaveState; /** The session has ended */ signedOut: boolean };
type Change<T> = (old: T) => T;

const SAVE_AFTER = 400;
const RETRY_AFTER = 10_000;
const TIMEOUT = 15_000;
/** Browsers refuse larger bodies for requests that outlive the page */
const KEEPALIVE_LIMIT = 60_000;

class Refused extends Error {
  status: number;
  constructor(status: number) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

export class StoredDocument<T> {
  private url: string;
  private current: Snapshot<T>;
  private empty: T;
  /** The document as the server has it, and its version; null before the first save */
  private base: T;
  private version: string | null = null;
  private exists = false;
  private loaded = false;
  private open: Change<T>[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  // Loading and saving never overlap, so an old answer cannot replace a newer one
  private queue: Promise<void> = Promise.resolve();
  private loading: Promise<void> | null = null;

  constructor(url: string, empty: T) {
    this.url = url;
    this.empty = empty;
    this.base = empty;
    this.current = { value: empty, state: "laden", signedOut: false };
  }

  snapshot = () => this.current;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  get unsaved() {
    return this.open.length > 0;
  }

  /** Loads the document, or looks for a newer version of it. */
  load = (): Promise<void> => {
    if (!this.loaded) this.set({ state: "laden" });
    this.loading ??= this.enqueue(async () => {
      try {
        await this.fetchBase();
        this.set({ state: this.current.state === "laden" ? "bereit" : this.current.state, signedOut: false });
      } catch (e) {
        // A document that is already shown stays; its next save checks the version
        if (!this.loaded) this.set({ state: "ungeladen", signedOut: e instanceof Refused && e.status === 401 });
      }
    }).finally(() => (this.loading = null));
    return this.loading;
  };

  update = (change: Change<T>) => {
    if (!this.loaded) return;
    this.open.push(change);
    this.set({ value: change(this.current.value) });
    this.saveIn(SAVE_AFTER);
  };

  /** Saves open changes now. */
  save = (): Promise<void> => {
    clearTimeout(this.timer);
    return this.enqueue(async () => {
      if (!this.unsaved) return;
      this.set({ state: "speichert" });
      try {
        for (let tries = 0; this.unsaved; tries++) {
          if (tries === 5) throw new Error("the document keeps changing");
          await this.put();
        }
        this.set({ state: "gespeichert", signedOut: false });
      } catch (e) {
        this.set({ state: "fehler", signedOut: e instanceof Refused && e.status === 401 });
        this.saveIn(RETRY_AFTER);
      }
    });
  };

  /** After a break, e.g. when the app comes back to the front or online. */
  resume = () => (this.unsaved ? this.save() : this.load());

  private async put() {
    const count = this.open.length;
    const value = this.current.value;
    const body = JSON.stringify(value);
    const res = await fetch(this.url, {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...this.condition() },
      body,
      keepalive: new TextEncoder().encode(body).length < KEEPALIVE_LIMIT,
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (res.ok) {
      this.base = value;
      this.version = res.headers.get("etag");
      this.exists = true;
      this.open.splice(0, count);
    } else if (res.status === 412) {
      // Someone else was faster, or it was this very save and its answer got lost
      if ((await this.fetchBase(false)) === body) this.open.splice(0, count);
      this.set({ value: this.open.reduce((v, change) => change(v), this.base) });
    } else throw new Refused(res.status);
  }

  private condition(): Record<string, string> {
    if (this.version) return { "If-Match": this.version };
    // A proxy may have removed the version; then the document cannot be checked
    return this.exists ? {} : { "If-None-Match": "*" };
  }

  private async fetchBase(show = true): Promise<string | null> {
    const res = await fetch(this.url, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT) });
    if (!res.ok && res.status !== 404) throw new Refused(res.status);
    const text = res.ok ? await res.text() : null;
    const version = res.ok ? res.headers.get("etag") : null;
    const changed = !this.loaded || !version || version !== this.version;
    if (changed) this.base = text === null ? this.empty : (JSON.parse(text) as T);
    this.version = version;
    this.exists = res.ok;
    this.loaded = true;
    if (show && changed) this.set({ value: this.open.reduce((v, change) => change(v), this.base) });
    return text;
  }

  private saveIn(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(this.save, ms);
  }
  private enqueue(run: () => Promise<void>) {
    return (this.queue = this.queue.then(run));
  }
  private set(patch: Partial<Snapshot<T>>) {
    this.current = { ...this.current, ...patch };
    this.listeners.forEach((l) => l());
  }
}
