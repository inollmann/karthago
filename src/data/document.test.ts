import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { StoredDocument } from "./document.ts";

type Data = { days: Record<string, number> };
const EMPTY: Data = { days: {} };
const rate = (day: string, v: number) => (d: Data): Data => ({ days: { ...d.days, [day]: v } });

/** The server: one document with a version, and a way to fail */
let saved: string | null;
let version: number;
let puts: number;
let fail: null | ((method: string) => Response | "offline" | "answer lost" | null);
const real = globalThis.fetch;

function write(text: string) {
  saved = text;
  version++;
}
beforeEach(() => {
  [saved, version, puts, fail] = [null, 0, 0, null];
  globalThis.fetch = (async (_: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const failure = fail?.(method);
    if (failure === "offline") throw new TypeError("offline");
    if (failure instanceof Response) return failure;
    const etag = () => ({ etag: `"${version}"` });
    if (method === "GET") return saved === null ? new Response(null, { status: 404 }) : new Response(saved, { headers: etag() });
    puts++;
    const h = init.headers as Record<string, string>;
    if (h["If-Match"] ? h["If-Match"] !== `"${version}"` : saved !== null) return new Response(null, { status: 412 });
    write(init.body as string);
    if (failure === "answer lost") throw new TypeError("offline");
    return new Response(null, { status: 204, headers: etag() });
  }) as typeof fetch;
});
const docs: StoredDocument<Data>[] = [];
const open = () => {
  const doc = new StoredDocument<Data>("/api/store/mood", EMPTY);
  docs.push(doc);
  return doc;
};
afterEach(async () => {
  // Ends the timers of failed saves
  fail = null;
  for (const doc of docs.splice(0)) await doc.save();
  globalThis.fetch = real;
});
const days = () => JSON.parse(saved!).days;

test("after a failed load nothing can be changed or saved", async () => {
  for (const failure of ["offline", "foreign page", 401, 500] as const) {
    write('{"days":{"2026-01-01":7}}');
    fail = () => (failure === "offline" ? failure : failure === "foreign page" ? new Response("<!doctype html>") : new Response(null, { status: failure }));
    const doc = open();
    await doc.load();
    assert.equal(doc.snapshot().state, "ungeladen");
    assert.equal(doc.snapshot().signedOut, failure === 401);
    doc.update(rate("2026-12-01", 3));
    fail = null;
    await doc.save();
    assert.equal(puts, 0);
    assert.deepEqual(days(), { "2026-01-01": 7 });
    await doc.resume();
    assert.equal(doc.snapshot().state, "bereit");
    assert.deepEqual(doc.snapshot().value.days, { "2026-01-01": 7 });
  }
});

test("without a document yet, the first change creates it", async () => {
  const doc = open();
  await doc.load();
  assert.equal(doc.snapshot().state, "bereit");
  doc.update(rate("2026-12-01", 3));
  await doc.save();
  assert.equal(doc.snapshot().state, "gespeichert");
  assert.deepEqual(days(), { "2026-12-01": 3 });
});

test("a failed save keeps the changes and saves them later", async () => {
  const doc = open();
  await doc.load();
  fail = () => "offline";
  doc.update(rate("2026-12-01", 3));
  await doc.save();
  doc.update(rate("2026-12-02", 4));
  assert.equal(doc.snapshot().state, "fehler");
  assert.ok(doc.unsaved);
  fail = null;
  await doc.resume();
  assert.deepEqual(days(), { "2026-12-01": 3, "2026-12-02": 4 });
  assert.ok(!doc.unsaved);
});

test("changes of two devices are both kept", async () => {
  write('{"days":{}}');
  const [phone, pc] = [open(), open()];
  await Promise.all([phone.load(), pc.load()]);
  phone.update(rate("2026-12-01", 3));
  await phone.save();
  pc.update(rate("2026-12-02", 9));
  await pc.save();
  assert.deepEqual(days(), { "2026-12-01": 3, "2026-12-02": 9 });
  await phone.resume();
  assert.deepEqual(phone.snapshot().value, pc.snapshot().value);
});

test("the first save of two devices keeps both", async () => {
  const [phone, pc] = [open(), open()];
  await Promise.all([phone.load(), pc.load()]);
  phone.update(rate("2026-12-01", 3));
  pc.update(rate("2026-12-02", 9));
  await Promise.all([phone.save(), pc.save()]);
  assert.deepEqual(days(), { "2026-12-01": 3, "2026-12-02": 9 });
});

test("a save whose answer got lost is not applied twice", async () => {
  write('{"days":{"n":1}}');
  const doc = open();
  await doc.load();
  fail = (method) => (method === "PUT" ? "answer lost" : null);
  doc.update((d) => ({ days: { n: d.days.n + 1 } }));
  await doc.save();
  assert.equal(doc.snapshot().state, "fehler");
  fail = null;
  await doc.save();
  assert.deepEqual(days(), { n: 2 });
  assert.equal(doc.snapshot().state, "gespeichert");
});

test("changes made during a save are saved as well", async () => {
  const doc = open();
  await doc.load();
  doc.update(rate("2026-12-01", 3));
  const saving = doc.save();
  doc.update(rate("2026-12-02", 4));
  await saving;
  await doc.save();
  assert.deepEqual(days(), { "2026-12-01": 3, "2026-12-02": 4 });
});
