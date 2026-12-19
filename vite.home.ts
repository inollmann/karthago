/*
 * Serves the private folder home/ under /home/ in dev and preview.
 *
 * The files deliberately stay outside public/, so `vite build` never copies
 * them into dist/. In production the web server does the same job: it maps
 * the folder to /home/ (see docs/flat.md).
 *
 * KARTHAGO_HOME points to another folder, e.g. an empty one to see the example.
 */
import { createReadStream, existsSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve, sep } from "node:path";
import type { Plugin } from "vite";

const TYPES: Record<string, string> = { ".json": "application/json", ".glb": "model/gltf-binary" };

export function homeFiles(): Plugin {
  let base = "/";
  const dir = resolve(process.env.KARTHAGO_HOME ?? "home");
  const serve = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = req.url?.split("?")[0] ?? "";
    // Depending on the server, the base path is still there or already removed
    const path = url.startsWith(base) ? `/${url.slice(base.length)}` : url;
    if (!path.startsWith("/home/")) return next();
    // Only plain file names of the two known types, nothing else in the folder
    const name = /^\/home\/([\w-]+(\.\w+))$/.exec(path);
    const file = name && TYPES[name[2]] ? resolve(dir, name[1]) : null;
    if (!file || !existsSync(file)) {
      res.statusCode = 404;
      return res.end();
    }
    const { size, mtimeMs } = statSync(file);
    const tag = `"${size}-${mtimeMs}"`;
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("ETag", tag);
    if (req.headers["if-none-match"] === tag) {
      res.statusCode = 304;
      return res.end();
    }
    res.setHeader("Content-Type", TYPES[name![2]]);
    res.setHeader("Content-Length", size);
    createReadStream(file).pipe(res);
  };
  return {
    name: "karthago-home",
    configResolved(config) {
      base = config.base;
    },
    configureServer(server) {
      server.middlewares.use(serve);
      server.watcher.add(dir);
      const reload = (file: string) => {
        if (file.startsWith(dir + sep)) server.ws.send({ type: "full-reload" });
      };
      server.watcher.on("change", reload).on("add", reload).on("unlink", reload);
    },
    configurePreviewServer(server) {
      server.middlewares.use(serve);
    },
  };
}
