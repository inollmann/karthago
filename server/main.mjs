#!/usr/bin/env node
/* Starts the Karthago server. Settings: see config.mjs. */
import { chownSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createApp } from "./app.mjs";
import { loadConfig } from "./config.mjs";

const config = loadConfig();

// Started as root (as Home Assistant does): read the options, hand the data
// folder to the user "node" and continue as that user
if (process.getuid?.() === 0) {
  const [uid, gid] = [1000, 1000];
  try {
    mkdirSync(config.data, { recursive: true });
    chownSync(config.data, uid, gid);
    for (const name of ["secret", "sessions.json"]) if (existsSync(join(config.data, name))) chownSync(join(config.data, name), uid, gid);
    process.setgroups?.([]);
    process.setgid(gid);
    process.setuid(uid);
  } catch (e) {
    console.warn(`Karthago: could not drop root rights (${e.code ?? e.message}), running as root.`);
  }
}

const { server, base } = await createApp(config);
server.listen(config.port, () => {
  const files = existsSync(config.home) ? readdirSync(config.home).filter((f) => /\.(json|glb)$/.test(f)) : [];
  console.log(`Karthago listens on port ${config.port}, base path ${base}`);
  console.log(`Own home: ${files.length ? files.join(", ") : "none, the example is shown"}`);
  console.log(`Login: ${config.auth ? "on" : "off (KARTHAGO_AUTH=off)"}`);
  console.log(`Home Assistant: ${config.ha ? config.ha.ws.replace(/\/\/[^/]*@/, "//") : "not configured, the flat view shows the demo"}`);
});
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => (server.close(() => process.exit(0)), server.closeAllConnections()));
