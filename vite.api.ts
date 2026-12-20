/*
 * The storage API of the server (server/store.mjs) in dev and preview, kept
 * in the git-ignored folder .data/. There is no login in development.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve } from "node:path";
import type { Plugin } from "vite";
// @ts-expect-error plain JavaScript module of the server
import { handleStore } from "./server/store.mjs";

export function storeApi(): Plugin {
  const dir = resolve(process.env.KARTHAGO_DATA ?? ".data");
  let base = "/";
  const serve = (req: IncomingMessage, res: ServerResponse, next: (e?: unknown) => void) => {
    const url = req.url?.split("?")[0] ?? "";
    const path = url.startsWith(base) ? `/${url.slice(base.length)}` : url;
    handleStore(req, res, path, dir).then((done: boolean) => done || next(), next);
  };
  return {
    name: "karthago-store",
    configResolved(config) {
      base = config.base;
    },
    configureServer: (server) => void server.middlewares.use(serve),
    configurePreviewServer: (server) => void server.middlewares.use(serve),
  };
}
