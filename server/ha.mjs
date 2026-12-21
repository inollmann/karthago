/*
 * Bridge to Home Assistant.
 *
 * The server holds the token and talks to Home Assistant over its WebSocket
 * API. The browser only sees the entities named in home.json and can only send
 * the commands of the flat view (src/flat/client.ts); nothing else reaches Home
 * Assistant.
 *
 *   GET  /api/ha/events   Server-Sent Events: "status", "states" (all), "state" (one)
 *   POST /api/ha/command  one command as JSON
 *
 * Without a connection configured both answer 404 and the browser stays in demo
 * mode.
 */
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/** The attributes the flat view reads; everything else stays on the server */
const ATTRIBUTES = ["brightness", "color_mode", "rgb_color", "color_temp_kelvin", "temperature", "current_temperature", "battery_level", "device_class"];
const RETRY = [1, 2, 5, 10, 30];

const hex = (c) => typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c);
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const domain = (id) => id.slice(0, id.indexOf("."));

/** Entities and commands that home.json allows */
export function homeRules(home) {
  const lights = new Map((home.lights ?? []).map((l) => [l.id, l]));
  const devices = new Map((home.devices ?? []).map((d) => [d.id, d]));
  const scenes = new Set((home.scenes ?? []).map((s) => s.id));
  const entities = new Set([
    ...lights.keys(),
    ...devices.keys(),
    ...scenes,
    ...(home.openings ?? []).map((o) => o.id),
    ...(home.rooms ?? []).flatMap((r) => Object.values(r.sensors ?? {}).flat()),
    ...(home.devices ?? []).flatMap((d) => [d.battery, d.remaining]),
  ]);
  entities.delete(undefined);
  return { lights, devices, scenes, entities };
}

/**
 * Turns a command of the browser into service calls, or throws when the command
 * is not allowed.
 */
export function serviceCalls(command, rules) {
  const fail = () => {
    throw Object.assign(new Error("command not allowed"), { status: 400 });
  };
  const call = (service, entity_id, data = {}) => {
    const [d, s] = service.split(".");
    return { domain: d, service: s, service_data: data, target: { entity_id } };
  };
  const c = command ?? {};
  const device = (type) => (rules.devices.get(c.id)?.type === type ? c.id : fail());
  switch (c.type) {
    case "light": {
      if (!rules.lights.has(c.id) || typeof c.set !== "object" || !c.set) fail();
      const { on, brightness, kelvin, color } = c.set;
      if (on === false) return [call("light.turn_off", c.id)];
      const data = {};
      if (brightness !== undefined) data.brightness_pct = Number.isFinite(brightness) ? Math.min(100, Math.max(1, Math.round(brightness))) : fail();
      if (hex(color)) data.rgb_color = rgb(color);
      else if (kelvin !== undefined) data.color_temp_kelvin = Number.isFinite(kelvin) ? Math.round(kelvin) : fail();
      return [call("light.turn_on", c.id, data)];
    }
    case "lights-off": {
      const ids = [...rules.lights.values()].filter((l) => !c.room || l.room === c.room).map((l) => l.id);
      return ids.length ? [call("light.turn_off", ids)] : [];
    }
    case "scene":
      if (!rules.scenes.has(c.id)) fail();
      return [call(`${domain(c.id)}.turn_on`, c.id)];
    case "heating": {
      const id = device("heating");
      const calls = [];
      if (typeof c.set?.on === "boolean") calls.push(call("climate.set_hvac_mode", id, { hvac_mode: c.set.on ? "heat" : "off" }));
      if (c.set?.target !== undefined)
        calls.push(call("climate.set_temperature", id, { temperature: Number.isFinite(c.set.target) ? c.set.target : fail() }));
      return calls.length ? calls : fail();
    }
    case "vacuum": {
      const id = device("vacuum");
      return c.action === "start" ? [call("vacuum.start", id)] : c.action === "dock" ? [call("vacuum.return_to_base", id)] : fail();
    }
    case "switch":
      if (typeof c.on !== "boolean") fail();
      return [call(c.on ? "homeassistant.turn_on" : "homeassistant.turn_off", device("switch"))];
    default:
      return fail();
  }
}

const slim = (s) => ({
  state: s.state,
  attributes: Object.fromEntries(ATTRIBUTES.filter((k) => s.attributes?.[k] !== undefined).map((k) => [k, s.attributes[k]])),
});

/**
 * Keeps one connection to Home Assistant and the states of the allowed entities.
 * `ws` is the WebSocket address, `token` a long-lived access token or the Supervisor
 * token.
 */
export function createBridge({ ws: address, token, homeDir }) {
  const clients = new Set();
  let states = {};
  let connected = false;
  let socket = null;
  let nextId = 1;
  const waiting = new Map();
  let rules = { lights: new Map(), devices: new Map(), scenes: new Set(), entities: new Set() };
  let homeStamp = 0;

  /** home.json is read again when it changed */
  function currentRules() {
    try {
      const file = join(homeDir, "home.json");
      const stamp = statSync(file).mtimeMs;
      if (stamp !== homeStamp) {
        rules = homeRules(JSON.parse(readFileSync(file, "utf8")));
        homeStamp = stamp;
      }
    } catch {
      // No own home: nothing is allowed
    }
    return rules;
  }

  function emit(event, data, to = clients) {
    const line = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of to) res.write(line);
  }

  function request(message) {
    return new Promise((resolve, reject) => {
      if (!connected) return reject(Object.assign(new Error("Home Assistant not connected"), { status: 503 }));
      const id = nextId++;
      waiting.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, ...message }));
    });
  }

  let attempt = 0;
  function connect() {
    const ws = new WebSocket(address);
    socket = ws;
    ws.onmessage = async ({ data }) => {
      const m = JSON.parse(data);
      if (m.type === "auth_required") return ws.send(JSON.stringify({ type: "auth", access_token: token }));
      if (m.type === "auth_invalid") {
        console.error("Home Assistant: the token was refused");
        return ws.close();
      }
      if (m.type === "auth_ok") {
        connected = true;
        attempt = 0;
        console.log("Home Assistant: connected");
        try {
          await request({ type: "subscribe_events", event_type: "state_changed" });
          const all = await request({ type: "get_states" });
          const allowed = currentRules().entities;
          states = Object.fromEntries(all.filter((s) => allowed.has(s.entity_id)).map((s) => [s.entity_id, slim(s)]));
          emit("status", { connected: true });
          emit("states", states);
        } catch (e) {
          console.error(`Home Assistant: ${e.message}`);
        }
        return;
      }
      if (m.type === "event") {
        const { entity_id, new_state } = m.event?.data ?? {};
        if (!currentRules().entities.has(entity_id)) return;
        if (new_state) states[entity_id] = slim(new_state);
        else delete states[entity_id];
        return emit("state", { id: entity_id, state: states[entity_id] ?? null });
      }
      if (m.type === "result" && waiting.has(m.id)) {
        const { resolve, reject } = waiting.get(m.id);
        waiting.delete(m.id);
        if (m.success) resolve(m.result);
        else reject(Object.assign(new Error(m.error?.message ?? "failed"), { status: 502 }));
      }
    };
    ws.onclose = () => {
      if (connected) console.warn("Home Assistant: connection lost");
      connected = false;
      for (const { reject } of waiting.values()) reject(Object.assign(new Error("connection lost"), { status: 503 }));
      waiting.clear();
      emit("status", { connected: false });
      if (socket === ws) setTimeout(connect, RETRY[Math.min(attempt++, RETRY.length - 1)] * 1000);
    };
    ws.onerror = () => {};
  }
  connect();

  return {
    /** Answers the two routes; false for every other path */
    async handle(req, res, path) {
      if (path === "/api/ha/events" && req.method === "GET") {
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
        clients.add(res);
        emit("status", { connected }, [res]);
        if (connected) emit("states", states, [res]);
        const ping = setInterval(() => res.write(": ping\n\n"), 25_000);
        req.on("close", () => (clients.delete(res), clearInterval(ping)));
        return true;
      }
      if (path === "/api/ha/command" && req.method === "POST") {
        if (!/^application\/json\b/.test(req.headers["content-type"] ?? "")) {
          res.writeHead(415);
          return res.end(), true;
        }
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 4096) throw Object.assign(new Error("too large"), { status: 413 });
        }
        let command;
        try {
          command = JSON.parse(body);
        } catch {
          throw Object.assign(new Error("bad json"), { status: 400 });
        }
        for (const call of serviceCalls(command, currentRules())) await request({ type: "call_service", ...call });
        res.writeHead(204, { "Cache-Control": "no-store" });
        return res.end(), true;
      }
      return false;
    },
    close() {
      const ws = socket;
      socket = null;
      ws?.close();
      for (const res of clients) res.end();
    },
  };
}

/**
 * Where to reach Home Assistant: as a Home Assistant app the Supervisor gives a
 * token, elsewhere KARTHAGO_HA_URL with KARTHAGO_HA_TOKEN or KARTHAGO_HA_TOKEN_FILE.
 */
export function haConfig(env) {
  if (env.KARTHAGO_HA_URL) {
    const token = env.KARTHAGO_HA_TOKEN ?? (env.KARTHAGO_HA_TOKEN_FILE ? readFileSync(env.KARTHAGO_HA_TOKEN_FILE, "utf8").trim() : "");
    return token ? { ws: env.KARTHAGO_HA_URL.replace(/^http/, "ws").replace(/\/$/, "") + "/api/websocket", token } : null;
  }
  if (env.SUPERVISOR_TOKEN) return { ws: "ws://supervisor/core/websocket", token: env.SUPERVISOR_TOKEN };
  return null;
}
