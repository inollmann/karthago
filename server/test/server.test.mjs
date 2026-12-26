import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { createApp } from "../app.mjs";

const PASSWORD = "richtiges Passwort";

function fixture(base = "/") {
  const root = mkdtempSync(join(tmpdir(), "karthago-test-"));
  const dist = join(root, "dist");
  for (const dir of ["assets", "brand"]) mkdirSync(join(dist, dir), { recursive: true });
  writeFileSync(join(dist, "index.html"), `<!doctype html><script type="module" src="${base}assets/index-abc.js"></script>`);
  writeFileSync(join(dist, "assets/index-abc.js"), "console.log(1);".repeat(200));
  writeFileSync(join(dist, "brand/karthago-logo-stacked.svg"), "<svg/>");
  writeFileSync(join(dist, "manifest.webmanifest"), '{"name":"Karthago"}');
  writeFileSync(join(root, "secret.txt"), "outside");
  mkdirSync(join(root, "home"));
  writeFileSync(join(root, "home/home.json"), '{"name":"Test"}');
  writeFileSync(join(root, "home/notes.md"), "private");
  return { dist, home: join(root, "home"), data: join(root, "data"), root };
}

async function start(config, authOptions) {
  const { server } = await createApp({ port: 0, auth: true, password: PASSWORD, ...config }, authOptions);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const request = (path, options = {}) => fetch(url + path, { redirect: "manual", ...options });
  const login = (password, next = "/") =>
    request("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ password, next }),
    });
  return { server, request, login, close: () => new Promise((done) => (server.close(done), server.closeAllConnections())) };
}

const sessionOf = (res) => /karthago_session=([^;]*)/.exec(res.headers.get("set-cookie") ?? "")?.[1];

describe("without a session", () => {
  let app;
  before(async () => (app = await start(fixture())));
  after(() => app.close());

  test("pages show the login", async () => {
    for (const path of ["/", "/wohnung", "/einstellungen"]) {
      const res = await app.request(path);
      assert.equal(res.status, 401);
      const body = await res.text();
      assert.match(body, /<form method="post" action="\/auth\/login">/);
      assert.match(body, new RegExp(`name="next" value="${path}"`));
      assert.doesNotMatch(body, /index-abc/);
    }
  });

  test("files and the own home are refused", async () => {
    for (const path of ["/assets/index-abc.js", "/home/home.json", "/index.html", "/LICENSE.md"]) {
      const res = await app.request(path);
      assert.equal(res.status, 401, path);
      assert.equal(await res.text(), "");
    }
  });

  test("the login page, its style, the logo and the health check are open", async () => {
    assert.equal((await app.request("/auth/login.css")).status, 200);
    assert.equal((await app.request("/brand/karthago-logo-stacked.svg")).status, 200);
    assert.equal((await app.request("/auth/health")).status, 204);
  });

  test("what a browser needs to install the app is open", async () => {
    const manifest = await app.request("/manifest.webmanifest");
    assert.equal(manifest.status, 200);
    assert.equal(manifest.headers.get("content-type"), "application/manifest+json");
    const worker = await app.request("/sw.js");
    assert.equal(worker.status, 200);
    assert.match(worker.headers.get("content-type"), /^text\/javascript/);
    const offline = await app.request("/auth/offline");
    assert.equal(offline.status, 200);
    assert.match(await offline.text(), /nicht erreichbar/);
  });

  test("every answer carries the security headers", async () => {
    const res = await app.request("/");
    assert.match(res.headers.get("content-security-policy"), /frame-ancestors 'self'/);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("cache-control"), "no-store");
  });
});

describe("login", () => {
  test("the right password opens a session, logout ends it", async () => {
    const app = await start(fixture());
    const res = await app.login(PASSWORD, "/wohnung");
    assert.equal(res.status, 303);
    assert.equal(res.headers.get("location"), "/wohnung");
    assert.match(res.headers.get("set-cookie"), /HttpOnly; SameSite=Lax/);
    assert.doesNotMatch(res.headers.get("set-cookie"), /Secure/);
    const cookie = `karthago_session=${sessionOf(res)}`;
    assert.equal((await app.request("/wohnung", { headers: { cookie } })).status, 200);
    assert.equal(await (await app.request("/home/home.json", { headers: { cookie } })).text(), '{"name":"Test"}');
    const out = await app.request("/auth/logout", { method: "POST", headers: { cookie } });
    assert.equal(out.status, 303);
    assert.match(out.headers.get("set-cookie"), /Max-Age=0/);
    assert.equal((await app.request("/wohnung", { headers: { cookie } })).status, 401);
    await app.close();
  });

  test("over HTTPS the cookie is marked Secure", async () => {
    const app = await start(fixture());
    const res = await app.request("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Forwarded-Proto": "https" },
      body: new URLSearchParams({ password: PASSWORD }),
    });
    assert.match(res.headers.get("set-cookie"), /; Secure/);
    await app.close();
  });

  test("a wrong password is refused, and guessing is slowed down", async () => {
    let now = 1_000_000;
    const app = await start(fixture(), { freeAttempts: 3, firstLockSeconds: 30, now: () => now });
    for (let i = 0; i < 2; i++) {
      const res = await app.login("falsch");
      assert.equal(res.status, 401);
      assert.equal(sessionOf(res), undefined);
      assert.match(await res.text(), /Falsches Passwort\./);
    }
    assert.match(await (await app.login("falsch")).text(), /nächste Versuch ist in 30 Sekunden/);
    // Locked: even the right password waits
    const locked = await app.login(PASSWORD);
    assert.equal(locked.status, 429);
    assert.equal(sessionOf(locked), undefined);
    now += 31_000;
    await app.login("falsch");
    assert.equal((await app.login(PASSWORD)).status, 429, "the second lock is longer");
    now += 61_000;
    assert.equal((await app.login(PASSWORD)).status, 303);
    await app.close();
  });

  test("after the login, only paths inside the app are followed", async () => {
    const app = await start(fixture());
    for (const next of ["//evil.example", "/\\evil.example", "https://evil.example", "evil", "/auth/logout", "/a b"]) {
      assert.equal((await app.login(PASSWORD, next)).headers.get("location"), "/", next);
    }
    await app.close();
  });

  test("large requests are refused", async () => {
    const app = await start(fixture());
    const res = await app.login("x".repeat(10_000)).catch(() => null);
    assert.ok(!res || res.status === 413);
    await app.close();
  });
});

describe("with a session", () => {
  let app, cookie;
  before(async () => {
    app = await start(fixture());
    cookie = `karthago_session=${sessionOf(await app.login(PASSWORD))}`;
  });
  after(() => app.close());
  const get = (path, headers = {}) => app.request(path, { headers: { cookie, ...headers } });

  test("app routes get index.html, missing files a 404", async () => {
    assert.match(await (await get("/finanzen")).text(), /index-abc/);
    assert.equal((await get("/assets/missing.js")).status, 404);
    assert.equal((await get("/home/missing.json")).status, 404);
  });

  test("assets are cached and compressed", async () => {
    const res = await get("/assets/index-abc.js", { "accept-encoding": "gzip" });
    assert.match(res.headers.get("cache-control"), /immutable/);
    assert.equal(res.headers.get("content-encoding"), "gzip");
    assert.equal((await get("/assets/index-abc.js", { "if-none-match": res.headers.get("etag") })).status, 304);
  });

  test("nothing outside the folders and no other files of home", async () => {
    for (const path of ["/../secret.txt", "/%2e%2e/secret.txt", "/home/..%2fsecret.txt", "/home/notes.md", "/assets/%2e%2e%2f%2e%2e%2fsecret.txt", "/%00"]) {
      const res = await get(path);
      assert.notEqual(await res.text(), "outside", path);
      assert.ok(res.status === 404 || res.status === 400 || /index-abc/.test(await (await get(path)).text()), `${path}: ${res.status}`);
    }
    assert.equal((await get("/home/notes.md")).status, 404);
  });

  test("a forged or old cookie does not count", async () => {
    assert.equal((await app.request("/", { headers: { cookie: "karthago_session=forged" } })).status, 401);
  });
});

test("sessions survive a restart, but not a new password", async () => {
  const files = fixture();
  let app = await start(files);
  const cookie = `karthago_session=${sessionOf(await app.login(PASSWORD))}`;
  await app.close();
  app = await start(files);
  assert.equal((await app.request("/", { headers: { cookie } })).status, 200);
  await app.close();
  app = await start({ ...files, password: "ein anderes Passwort" });
  assert.equal((await app.request("/", { headers: { cookie } })).status, 401);
  await app.close();
  assert.doesNotMatch(readFileSync(join(files.data, "sessions.json"), "utf8"), new RegExp(cookie.split("=")[1]));
});

test("without a password everything stays locked", async () => {
  const app = await start({ ...fixture(), password: "kurz" });
  const res = await app.request("/");
  assert.equal(res.status, 503);
  assert.match(await res.text(), /kein Passwort festgelegt/);
  assert.equal((await app.request("/home/home.json")).status, 503);
  assert.equal((await app.login("kurz")).status, 503);
  await app.close();
});

test("below a base path", async () => {
  const app = await start(fixture("/karthago/"));
  const page = await (await app.request("/wohnung")).text();
  assert.match(page, /action="\/karthago\/auth\/login"/);
  assert.match(page, /href="\/karthago\/auth\/login.css"/);
  assert.match(page, /href="\/karthago\/manifest.webmanifest"/);
  assert.match(await (await app.request("/karthago/auth/offline")).text(), /href="\/karthago\/auth\/login.css"/);
  const res = await app.login(PASSWORD, "/wohnung");
  assert.equal(res.headers.get("location"), "/karthago/wohnung");
  assert.match(res.headers.get("set-cookie"), /Path=\/karthago\//);
  // Also when the proxy keeps the base path
  const cookie = `karthago_session=${sessionOf(res)}`;
  assert.equal((await app.request("/karthago/assets/index-abc.js", { headers: { cookie } })).status, 200);
  await app.close();
});

test("the store keeps documents per collection, only for a session", async () => {
  const app = await start(fixture());
  const json = { "Content-Type": "application/json" };
  assert.equal((await app.request("/api/store/mood")).status, 401);
  assert.equal((await app.request("/api/store/mood", { method: "PUT", headers: json, body: "{}" })).status, 401);
  const cookie = `karthago_session=${sessionOf(await app.login(PASSWORD))}`;
  const put = (name, body, type = "application/json") => app.request(`/api/store/${name}`, { method: "PUT", headers: { cookie, "Content-Type": type }, body });
  assert.equal((await app.request("/api/store/mood", { headers: { cookie } })).status, 404);
  assert.equal((await put("mood", '{"days":{"2026-12-20":7}}')).status, 204);
  assert.deepEqual(await (await app.request("/api/store/mood", { headers: { cookie } })).json(), { days: { "2026-12-20": 7 } });
  // A save that is based on an old version is refused
  const etag = (await app.request("/api/store/mood", { headers: { cookie } })).headers.get("etag");
  const putIf = (body, headers) => app.request("/api/store/mood", { method: "PUT", headers: { cookie, ...json, ...headers }, body });
  assert.equal((await putIf("{}", { "If-None-Match": "*" })).status, 412);
  const newer = await putIf('{"days":{}}', { "If-Match": etag });
  assert.equal(newer.status, 204);
  assert.notEqual(newer.headers.get("etag"), etag);
  assert.equal((await putIf("{}", { "If-Match": etag })).status, 412);
  assert.equal((await putIf("{}", { "If-Match": newer.headers.get("etag") })).status, 204);
  assert.equal((await put("mood", "kein json")).status, 400);
  assert.equal((await put("mood", "a=1", "application/x-www-form-urlencoded")).status, 415, "forms cannot write");
  assert.equal((await put("..%2fsecret", "{}")).status, 404);
  assert.equal((await put("Mood", "{}")).status, 404);
  assert.equal((await app.request("/api/nothing", { headers: { cookie } })).status, 404);
  await app.close();
});

test("an unreadable document is an error, not a missing one", async () => {
  const config = { ...fixture(), auth: false, password: "" };
  mkdirSync(join(config.data, "store/mood.json"), { recursive: true });
  const app = await start(config);
  assert.equal((await app.request("/api/store/mood")).status, 500);
  assert.equal((await app.request("/api/store/calendar")).status, 404);
  await app.close();
});

test("KARTHAGO_AUTH=off serves without a login", async () => {
  const app = await start({ ...fixture(), auth: false, password: "" });
  assert.equal((await app.request("/home/home.json")).status, 200);
  await app.close();
});
