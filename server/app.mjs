/*
 * The Karthago server: the built app, the own home, and the login in front
 * of both. Only the login page, its style sheet, the logo, the health check
 * and what a browser needs to install the app are open without a session.
 */
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Auth, MIN_PASSWORD } from "./auth.mjs";
import { find, send } from "./files.mjs";
import { loginPage, offlinePage, setupPage } from "./pages.mjs";
import { handleStore } from "./store.mjs";
import { createBridge } from "./ha.mjs";

const COOKIE = "karthago_session";
const NO_STORE = "no-store";
const CSP = [
  "default-src 'self'",
  // wasm and blob: are needed to load the 3D models
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");
const SERVER_DIR = fileURLToPath(new URL(".", import.meta.url)).replace(/\/$/, "");

/** The path the app was built for (KARTHAGO_BASE), read from its index.html. */
function basePath(dist) {
  const html = readFileSync(join(dist, "index.html"), "utf8");
  return /\ssrc="([^"]*?)assets\//.exec(html)?.[1] || "/";
}

function cookie(req, name) {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return "";
}

function readForm(req, limit = 4096) {
  return new Promise((done, fail) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        fail(Object.assign(new Error("too large"), { status: 413 }));
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on("end", () => done(new URLSearchParams(Buffer.concat(chunks).toString("utf8"))));
    req.on("error", fail);
  });
}

/** A path inside the app to return to after the login; anything else leads to the start. */
function safeNext(value) {
  return typeof value === "string" && /^\/(?![/\\])[^\s\\]*$/.test(value) && !value.startsWith("/auth/") ? value : "/";
}

/**
 * @param {ReturnType<import("./config.mjs").loadConfig>} config
 * @param {object} [authOptions]  overrides for tests
 */
export async function createApp(config, authOptions = {}) {
  const base = basePath(config.dist);
  const index = await find(config.dist, "/index.html");
  const passwordOk = config.password.length >= MIN_PASSWORD;
  let auth = null;
  if (config.auth && passwordOk) {
    auth = new Auth({ password: config.password, data: config.data, ...authOptions });
    await auth.init();
  }
  const bridge = config.ha ? createBridge({ ...config.ha, homeDir: config.home }) : null;
  if (config.auth && !passwordOk)
    console.error(`Karthago: no password set, or shorter than ${MIN_PASSWORD} characters. Everything stays locked.`);

  function html(res, status, body) {
    res.writeHead(status, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": NO_STORE });
    res.end(body);
  }

  function redirect(res, path, headers = {}) {
    res.writeHead(303, { Location: base + path.slice(1), "Cache-Control": NO_STORE, ...headers });
    res.end();
  }

  function sessionCookie(req, token, maxAge) {
    const secure = req.headers["x-forwarded-proto"] === "https" || req.socket.encrypted ? "; Secure" : "";
    return `${COOKIE}=${token}; Path=${base}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`;
  }

  // Behind a proxy that forwards a request without removing the base path
  const strip = (path) => (base !== "/" && (path + "/").startsWith(base) ? `/${path.slice(base.length)}` : path);

  async function handle(req, res) {
    res.setHeader("Content-Security-Policy", CSP);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");

    let path;
    try {
      path = strip(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname));
    } catch {
      res.writeHead(400);
      return res.end();
    }
    const read = req.method === "GET" || req.method === "HEAD";
    if (!read && req.method !== "POST" && !(req.method === "PUT" && path.startsWith("/api/"))) {
      res.writeHead(405, { Allow: "GET, HEAD, POST" });
      return res.end();
    }

    // Open without a session
    if (path === "/auth/health") {
      res.writeHead(204);
      return res.end();
    }
    if (read && path === "/auth/login.css") return send(req, res, await find(SERVER_DIR, "/login.css"), "no-cache");
    // For the installed app; none of it is private
    if (read && path === "/auth/offline") return html(res, 200, offlinePage(base));
    if (read && path === "/sw.js") return send(req, res, await find(SERVER_DIR, "/worker.mjs"), "no-cache");
    if (read && (path === "/manifest.webmanifest" || path.startsWith("/brand/"))) {
      const found = await find(config.dist, path);
      if (found) return send(req, res, found, "no-cache");
    }

    if (config.auth && !auth) return html(res, 503, setupPage(base));

    const token = cookie(req, COOKIE);
    if (path === "/auth/login" && req.method === "POST") {
      const form = await readForm(req);
      const next = safeNext(form.get("next"));
      const client = req.socket.remoteAddress ?? "";
      const { token: created, wait } = auth ? await auth.login(client, form.get("password") ?? "") : { token: "" };
      if (created !== undefined) return redirect(res, next, auth ? { "Set-Cookie": sessionCookie(req, created, auth.ttl / 1000) } : {});
      const message = wait
        ? `Zu viele Versuche. Bitte in ${wait} Sekunden erneut versuchen.`
        : auth.waitSeconds(client)
          ? `Falsches Passwort. Der nächste Versuch ist in ${auth.waitSeconds(client)} Sekunden möglich.`
          : "Falsches Passwort.";
      return html(res, wait ? 429 : 401, loginPage({ base, next, message, error: true }));
    }
    if (path === "/auth/logout" && req.method === "POST") {
      auth?.logout(token);
      return redirect(res, "/", { "Set-Cookie": sessionCookie(req, "", 0) });
    }

    if (auth && !auth.check(token)) {
      // Pages get the login, everything else just the refusal
      const page = read && !/^\/(assets|home|api)\//.test(path) && !/\.\w+$/.test(path);
      if (page) return html(res, 401, loginPage({ base, next: safeNext(path) }));
      res.writeHead(401, { "Cache-Control": NO_STORE });
      return res.end();
    }
    if (read && path.startsWith("/auth/")) return redirect(res, "/");
    if (await handleStore(req, res, path, config.data)) return;
    if (bridge && (await bridge.handle(req, res, path))) return;
    if (path.startsWith("/api/")) {
      res.writeHead(404, { "Cache-Control": NO_STORE });
      return res.end();
    }
    if (!read) {
      res.writeHead(404);
      return res.end();
    }

    // The own home: only plain file names of the two known types
    const own = /^\/home\/([\w-]+\.(?:json|glb))$/.exec(path);
    if (own) {
      const found = await find(config.home, `/${own[1]}`);
      if (found) return send(req, res, found, "private, no-cache");
    } else if (!path.startsWith("/home/")) {
      const found = await find(config.dist, path);
      if (found && found.file !== index.file)
        return send(req, res, found, path.startsWith("/assets/") ? "private, max-age=31536000, immutable" : "private, no-cache");
      // The app has its own routing
      if (!found && !/\.\w+$/.test(path)) return send(req, res, index, "private, no-cache");
      if (found) return send(req, res, index, "private, no-cache");
    }
    res.writeHead(404, { "Cache-Control": NO_STORE });
    res.end();
  }

  const server = createServer((req, res) => {
    handle(req, res).catch((e) => {
      if (!e.status) console.error(e);
      if (!res.headersSent) res.writeHead(e.status ?? 500);
      res.end();
    });
  });
  server.on("close", () => bridge?.close());
  server.headersTimeout = 20_000;
  server.requestTimeout = 60_000;
  return { server, base };
}
