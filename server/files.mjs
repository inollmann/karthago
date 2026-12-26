/* Sends files from a folder, with caching and gzip, and never outside it. */
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { gzipSync } from "node:zlib";

export const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
  ".glb": "model/gltf-binary",
};
const COMPRESS = new Set([".html", ".js", ".css", ".svg", ".json", ".md", ".txt", ".webmanifest"]);
const gzipped = new Map();

/** The file for a URL path inside root, or null. */
export async function find(root, path) {
  if (path.includes("\0") || path.split("/").some((part) => part === ".." || part === ".")) return null;
  const file = resolve(root, `.${path}`);
  if (file !== root && !file.startsWith(root + sep)) return null;
  try {
    const info = await stat(file);
    return info.isFile() ? { file, info } : null;
  } catch {
    return null;
  }
}

/**
 * @param {import("node:http").IncomingMessage} req
 * @param {import("node:http").ServerResponse} res
 * @param {{file: string, info: import("node:fs").Stats}} found
 * @param {string} cache  value of Cache-Control
 */
export async function send(req, res, { file, info }, cache, status = 200) {
  const ext = extname(file);
  const tag = `"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;
  res.setHeader("Content-Type", TYPES[ext] ?? "application/octet-stream");
  res.setHeader("Cache-Control", cache);
  res.setHeader("ETag", tag);
  if (status === 200 && req.headers["if-none-match"] === tag) {
    res.writeHead(304);
    return res.end();
  }
  let body = null;
  if (COMPRESS.has(ext) && info.size > 1024 && /\bgzip\b/.test(req.headers["accept-encoding"] ?? "")) {
    const key = `${file}|${tag}`;
    body = gzipped.get(key);
    if (!body) {
      body = gzipSync(await readFile(file));
      gzipped.set(key, body);
    }
    res.setHeader("Content-Encoding", "gzip");
  }
  if (COMPRESS.has(ext)) res.setHeader("Vary", "Accept-Encoding");
  res.setHeader("Content-Length", body ? body.length : info.size);
  res.writeHead(status);
  if (req.method === "HEAD") return res.end();
  if (body) return res.end(body);
  createReadStream(file).on("error", () => res.destroy()).pipe(res);
}
