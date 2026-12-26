import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
// The real storage of the server, so that the tests see what ends up on disk
import { handleStore } from "../../server/store.mjs";
import { StoredDocument } from "./document.ts";

type Doc = { items: string[] };
const EMPTY: Doc = { items: [] };
const REAL: Doc = { items: ["real"] };
const DELAY = 5;

const dir = mkdtempSync(join(tmpdir(), "karthago-doc-"));
mkdirSync(join(dir, "store"));
const file = join(dir, "store/test.json");
const stored = () => JSON.parse(readFileSync(file, "utf8"));

/** Status to refuse requests with, "drop" to cut the connection, "html" for a foreign page */
let fault: number | "drop" | "html" | null = null;
let requests: string[] = [];
let hold: Promise<void> | null = null;
const server = createServer(async (req, res) => {
  requests.push(req.method!);
  await hold;
  if (fault === "drop") return void req.socket.destroy();
  if (fault === "html") return void res.end("<!doctype html>");
  if (fault) return void res.writeHead(fault).end();
  await handleStore(req, res, req.url, dir);
});
let base = "";
before(async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/store/`;
});
after(() => {
  server.close();
  server.closeAllConnections();
});
beforeEach(() => {
  fault = null;
  hold = null;
  requests = [];
  writeFileSync(file, JSON.stringify(REAL));
});

const open = (name = "test") => new StoredDocument<Doc>(base + name, EMPTY, DELAY);
const add = (item: string) => (d: Doc) => ({ items: [...d.items, item] });
const reaches = (doc: StoredDocument<Doc>, state: string) =>
  new Promise<void>((done, fail) => {
    const timer = setTimeout(() => fail(new Error(`stays ${doc.snapshot().state}, not ${state}`)), 2000);
    const check = () => {
      if (doc.snapshot().state !== state) return;
      clearTimeout(timer);
      stop();
      done();
    };
    const stop = doc.subscribe(check);
    check();
  });
const pause = () => new Promise((done) => setTimeout(done, DELAY * 10));

for (const kind of [401, 500, "drop", "html"] as const)
  test(`a failed load (${kind}) followed by an edit changes nothing, a retry loads the data`, async () => {
    const doc = open();
    fault = kind;
    await doc.load();
    assert.equal(doc.snapshot().state, "ladefehler");
    assert.equal(doc.snapshot().expired, kind === 401);

    fault = null;
    doc.update(add("new"));
    await doc.save();
    await pause();
    assert.deepEqual(doc.snapshot().value, EMPTY);
    assert.deepEqual(stored(), REAL);
    assert.ok(!requests.includes("PUT"));

    doc.retry();
    await reaches(doc, "bereit");
    assert.deepEqual(doc.snapshot(), { value: REAL, state: "bereit", expired: false });
    doc.update(add("new"));
    await reaches(doc, "gespeichert");
    assert.deepEqual(stored(), { items: ["real", "new"] });
  });

test("edits while loading are ignored", async () => {
  const doc = open();
  const loading = doc.load();
  doc.update(add("new"));
  await loading;
  await pause();
  assert.deepEqual(doc.snapshot().value, REAL);
  assert.deepEqual(requests, ["GET"]);
});

test("404 is a new document and can be edited", async () => {
  const doc = open("fresh");
  await doc.load();
  assert.equal(doc.snapshot().state, "bereit");
  doc.update(add("first"));
  await reaches(doc, "gespeichert");
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "store/fresh.json"), "utf8")), { items: ["first"] });
});

test("a failed save keeps the edits and saves them on retry or with the next edit", async () => {
  const doc = open();
  await doc.load();
  fault = 401;
  doc.update(add("a"));
  await reaches(doc, "speicherfehler");
  assert.equal(doc.snapshot().expired, true);
  assert.equal(doc.unsaved, true);
  assert.deepEqual(doc.snapshot().value, { items: ["real", "a"] });
  assert.deepEqual(stored(), REAL);

  fault = null;
  doc.retry();
  await reaches(doc, "gespeichert");
  assert.deepEqual(stored(), { items: ["real", "a"] });

  fault = "drop";
  doc.update(add("b"));
  await reaches(doc, "speicherfehler");
  fault = null;
  doc.update(add("c"));
  await reaches(doc, "gespeichert");
  assert.deepEqual(stored(), { items: ["real", "a", "b", "c"] });
  assert.equal(doc.unsaved, false);
});

test("an edit during a save is saved afterwards, one request at a time", async () => {
  const doc = open();
  await doc.load();
  let release = () => {};
  hold = new Promise((done) => (release = done));
  doc.update(add("a"));
  await reaches(doc, "speichert");
  doc.update(add("b"));
  await pause();
  assert.deepEqual(requests, ["GET", "PUT"]);
  release();
  await reaches(doc, "gespeichert");
  assert.deepEqual(stored(), { items: ["real", "a", "b"] });
  assert.deepEqual(requests, ["GET", "PUT", "PUT"]);
});
