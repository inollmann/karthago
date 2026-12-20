/*
 * Password check, sessions and protection against guessing.
 *
 * The password is never stored. A key derived from it with scrypt and a
 * random secret is compared in constant time. Sessions are random tokens in
 * an HttpOnly cookie; the server keeps only their hashes, in a file, so a
 * restart does not log anyone out. A changed password ends all sessions.
 */
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

const derive = promisify(scrypt);
const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const hash = (token) => createHash("sha256").update(token).digest("base64url");

export const MIN_PASSWORD = 8;

export class Auth {
  /**
   * @param {object} o
   * @param {string} o.password
   * @param {string} o.data  writable folder; without one, sessions live in memory
   */
  constructor({ password, data, sessionDays = 30, freeAttempts = 5, firstLockSeconds = 30, maxLockSeconds = 900, now = Date.now }) {
    this.password = password;
    this.data = data;
    this.ttl = sessionDays * 86_400_000;
    this.freeAttempts = freeAttempts;
    this.firstLock = firstLockSeconds * 1000;
    this.maxLock = maxLockSeconds * 1000;
    this.now = now;
    /** @type {Map<string, {expires: number}>} */
    this.sessions = new Map();
    /** @type {Map<string, {fails: number, until: number}>} */
    this.failures = new Map();
    // One check at a time: each needs 32 MB and should not be run in parallel by a guesser
    this.queue = Promise.resolve();
  }

  async init() {
    let secret;
    try {
      mkdirSync(this.data, { recursive: true });
      secret = this.#read("secret", null);
      if (!secret) {
        secret = randomBytes(32).toString("base64url");
        writeFileSync(join(this.data, "secret"), secret, { mode: 0o600 });
      }
      this.persist = true;
    } catch (e) {
      console.warn(`Karthago: ${this.data} is not writable (${e.code}); sessions end when the server stops.`);
      secret = randomBytes(32).toString("base64url");
      this.persist = false;
    }
    this.salt = secret;
    this.key = await derive(this.password.normalize("NFC"), this.salt, 32, SCRYPT);
    // The fingerprint tells whether the password changed since the sessions were saved
    this.fingerprint = hash(this.key);
    const saved = this.persist ? this.#read("sessions.json", null) : null;
    if (saved) {
      const { fingerprint, sessions } = JSON.parse(saved);
      if (fingerprint === this.fingerprint) for (const [id, s] of Object.entries(sessions)) this.sessions.set(id, s);
    }
    this.#prune();
    this.#save();
  }

  #read(name, fallback) {
    try {
      return readFileSync(join(this.data, name), "utf8");
    } catch {
      return fallback;
    }
  }

  #save() {
    if (!this.persist) return;
    const file = join(this.data, "sessions.json");
    const body = JSON.stringify({ fingerprint: this.fingerprint, sessions: Object.fromEntries(this.sessions) });
    writeFileSync(`${file}.tmp`, body, { mode: 0o600 });
    renameSync(`${file}.tmp`, file);
  }

  #prune() {
    const now = this.now();
    for (const [id, s] of this.sessions) if (s.expires <= now) this.sessions.delete(id);
    for (const [key, f] of this.failures) if (f.until <= now && f.fails < this.freeAttempts) this.failures.delete(key);
  }

  /** Seconds a client has to wait before the next attempt, 0 if none. */
  waitSeconds(client) {
    const f = this.failures.get(client);
    return f && f.until > this.now() ? Math.ceil((f.until - this.now()) / 1000) : 0;
  }

  /**
   * @returns {Promise<{token?: string, wait?: number}>} a new session token, or how long to wait
   */
  login(client, password) {
    const run = async () => {
      const wait = this.waitSeconds(client);
      if (wait) return { wait };
      const key = await derive(String(password).normalize("NFC"), this.salt, 32, SCRYPT);
      if (!timingSafeEqual(key, this.key)) {
        const f = this.failures.get(client) ?? { fails: 0, until: 0 };
        f.fails += 1;
        if (f.fails >= this.freeAttempts) f.until = this.now() + Math.min(this.maxLock, this.firstLock * 2 ** (f.fails - this.freeAttempts));
        this.failures.set(client, f);
        if (this.failures.size > 10_000) this.#prune();
        return {};
      }
      this.failures.delete(client);
      const token = randomBytes(32).toString("base64url");
      this.#prune();
      this.sessions.set(hash(token), { expires: this.now() + this.ttl });
      this.#save();
      return { token };
    };
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => {});
    return result;
  }

  /** Whether the token belongs to a running session. Extends it once a day. */
  check(token) {
    if (!token) return false;
    const s = this.sessions.get(hash(token));
    if (!s) return false;
    const now = this.now();
    if (s.expires <= now) {
      this.sessions.delete(hash(token));
      return false;
    }
    if (s.expires - now < this.ttl - 86_400_000) {
      s.expires = now + this.ttl;
      this.#save();
    }
    return true;
  }

  logout(token) {
    if (token && this.sessions.delete(hash(token))) this.#save();
  }
}
