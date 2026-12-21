import { test } from "node:test";
import assert from "node:assert/strict";
import { haConfig, homeRules, serviceCalls } from "../ha.mjs";

const rules = homeRules({
  rooms: [{ id: "wz", sensors: { temperature: "sensor.t" } }],
  lights: [{ id: "light.a", room: "wz" }, { id: "light.b", room: "sz" }],
  devices: [{ type: "heating", id: "climate.h" }, { type: "switch", id: "input_boolean.n" }, { type: "vacuum", id: "vacuum.v", battery: "sensor.bat" }],
  scenes: [{ id: "scene.cosy" }],
  openings: [{ id: "binary_sensor.door" }],
});

test("only entities of home.json are passed on", () => {
  assert.deepEqual([...rules.entities].sort(), ["binary_sensor.door", "climate.h", "input_boolean.n", "light.a", "light.b", "scene.cosy", "sensor.bat", "sensor.t", "vacuum.v"]);
});

test("commands become service calls", () => {
  assert.deepEqual(serviceCalls({ type: "light", id: "light.a", set: { on: true, brightness: 40, color: "#ff0000" } }, rules), [
    { domain: "light", service: "turn_on", service_data: { brightness_pct: 40, rgb_color: [255, 0, 0] }, target: { entity_id: "light.a" } },
  ]);
  assert.deepEqual(serviceCalls({ type: "lights-off", room: "wz" }, rules)[0].target, { entity_id: ["light.a"] });
  assert.equal(serviceCalls({ type: "scene", id: "scene.cosy" }, rules)[0].service, "turn_on");
  assert.equal(serviceCalls({ type: "switch", id: "input_boolean.n", on: false }, rules)[0].service, "turn_off");
  assert.equal(serviceCalls({ type: "vacuum", id: "vacuum.v", action: "dock" }, rules)[0].service, "return_to_base");
  assert.equal(serviceCalls({ type: "heating", id: "climate.h", set: { target: 20 } }, rules)[0].service_data.temperature, 20);
});

test("anything else is refused", () => {
  for (const c of [
    { type: "light", id: "light.unknown", set: { on: true } },
    { type: "switch", id: "light.a", on: true },
    { type: "scene", id: "script.anything" },
    { type: "heating", id: "climate.h", set: { target: "hot" } },
    { type: "service", domain: "lock", service: "unlock" },
    null,
  ])
    assert.throws(() => serviceCalls(c, rules), { status: 400 });
});

test("connection settings", () => {
  assert.equal(haConfig({}), null);
  assert.equal(haConfig({ SUPERVISOR_TOKEN: "x" }).ws, "ws://supervisor/core/websocket");
  assert.equal(haConfig({ KARTHAGO_HA_URL: "https://ha.local:8123/", KARTHAGO_HA_TOKEN: "t" }).ws, "wss://ha.local:8123/api/websocket");
  assert.equal(haConfig({ KARTHAGO_HA_URL: "http://ha" }), null);
});
