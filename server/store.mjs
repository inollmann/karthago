/*
 * Storage for the modules until the PostgreSQL backend exists: one JSON
 * document per collection in <data>/store/<name>.json.
 *
 *   GET /api/store/<name>   the document, 404 before the first save, or
 *                           500 when it cannot be read
 *   PUT /api/store/<name>   replaces it; needs Content-Type: application/json,
 *                           which a form of another site cannot send
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const NAME = /^[a-z][a-z0-9-]{0,39}$/;
export const LIMIT = 2 * 1024 * 1024;

function body(req) {
  return new Promise((done, fail) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > LIMIT) {
        fail(Object.assign(new Error("too large"), { status: 413 }));
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on("end", () => done(Buffer.concat(chunks).toString("utf8")));
    req.on("error", fail);
  });
}

/** Answers a request to /api/store/…; returns false for other paths. */
export async function handleStore(req, res, path, dataDir) {
  const match = /^\/api\/store\/([^/]+)$/.exec(path);
  if (!match) return false;
  const reply = (status, text = "", type = "application/json") => {
    res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
    res.end(text);
  };
  if (!NAME.test(match[1])) return reply(404), true;
  const dir = join(dataDir, "store");
  const file = join(dir, `${match[1]}.json`);
  if (req.method === "GET") {
    try {
      reply(200, readFileSync(file, "utf8"));
    } catch (e) {
      // Only a missing file is "no document yet"; the app would replace an
      // unreadable one with an empty document
      if (e.code !== "ENOENT") throw e;
      reply(404);
    }
    return true;
  }
  if (req.method !== "PUT") {
    res.writeHead(405, { Allow: "GET, PUT" });
    return res.end(), true;
  }
  if (!/^application\/json\b/.test(req.headers["content-type"] ?? "")) return reply(415), true;
  const text = await body(req);
  try {
    JSON.parse(text);
  } catch {
    return reply(400), true;
  }
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${file}.tmp`, text, { mode: 0o600 });
  renameSync(`${file}.tmp`, file);
  reply(204);
  return true;
}
