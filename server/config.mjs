/*
 * Settings of the server, all from environment variables:
 *
 *   PORT                    8080
 *   KARTHAGO_HOME           folder with home.json and model.glb (/config)
 *   KARTHAGO_DATA           writable folder for sessions (/data)
 *   KARTHAGO_PASSWORD       the password, or
 *   KARTHAGO_PASSWORD_FILE  a file that contains it (Docker secrets)
 *   KARTHAGO_AUTH=off       no login, for use behind an own login proxy
 *   KARTHAGO_HA_URL         Home Assistant, e.g. http://homeassistant.local:8123, with
 *   KARTHAGO_HA_TOKEN       a long-lived access token, or
 *   KARTHAGO_HA_TOKEN_FILE  a file that contains it
 *
 * As a Home Assistant app, the password comes from the app's options
 * (/data/options.json) unless one of the variables is set, and Home Assistant
 * is reached through the Supervisor.
 */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { haConfig } from "./ha.mjs";

function readPassword(env, data) {
  if (env.KARTHAGO_PASSWORD) return env.KARTHAGO_PASSWORD;
  if (env.KARTHAGO_PASSWORD_FILE) return readFileSync(env.KARTHAGO_PASSWORD_FILE, "utf8").replace(/\r?\n$/, "");
  const options = join(data, "options.json");
  if (existsSync(options)) {
    const { password } = JSON.parse(readFileSync(options, "utf8"));
    if (typeof password === "string") return password;
  }
  return "";
}

export function loadConfig(env = process.env) {
  const data = resolve(env.KARTHAGO_DATA ?? "/data");
  return {
    port: Number(env.PORT ?? 8080),
    dist: resolve(env.KARTHAGO_DIST ?? fileURLToPath(new URL("../dist", import.meta.url))),
    home: resolve(env.KARTHAGO_HOME ?? "/config"),
    data,
    auth: env.KARTHAGO_AUTH !== "off",
    password: readPassword(env, data),
    ha: haConfig(env),
  };
}
