import { test } from "node:test";
import assert from "node:assert/strict";
import { fromEntities, minutesLeft, type LiveDefs } from "./live.ts";

const defs: LiveDefs = {
  lights: [{ id: "light.a", dim: true, kelvin: [2200, 6500] }],
  openings: [{ id: "binary_sensor.door" }],
  sensors: ["sensor.temp"],
  presence: ["binary_sensor.here"],
  devices: [
    { id: "climate.h", type: "heating" },
    { id: "vacuum.v", type: "vacuum", battery: "sensor.bat" },
    { id: "media_player.tv", type: "switch" },
    { id: "sensor.wash", type: "washer", remaining: "sensor.left" },
  ],
};
const e = (state: string, attributes: Record<string, unknown> = {}) => ({ state, attributes });

test("maps lights, openings, sensors and devices", () => {
  const s = fromEntities(
    {
      "light.a": e("on", { brightness: 128, color_mode: "hs", rgb_color: [255, 122, 26] }),
      "binary_sensor.door": e("on"),
      "sensor.temp": e("21.5"),
      "binary_sensor.here": e("off"),
      "climate.h": e("heat", { temperature: 22 }),
      "vacuum.v": e("cleaning"),
      "sensor.bat": e("80"),
      "media_player.tv": e("standby"),
      "sensor.wash": e("run"),
      "sensor.left": e("38"),
    },
    defs,
  );
  assert.deepEqual(s.lights["light.a"], { on: true, brightness: 50, kelvin: 2700, color: "#ff7a1a" });
  assert.equal(s.open["binary_sensor.door"], true);
  assert.deepEqual(s.sensors, { "sensor.temp": 21.5, "sensor.bat": 80 });
  assert.equal(s.presence["binary_sensor.here"], false);
  assert.deepEqual(s.heating["climate.h"], { on: true, target: 22 });
  assert.deepEqual(s.vacuums["vacuum.v"], { state: "cleaning", battery: 80 });
  assert.equal(s.switches["media_player.tv"], false);
  assert.equal(s.washers["sensor.wash"], 38);
});

test("white mode has no colour, unknown entities are off", () => {
  const s = fromEntities({ "light.a": e("on", { color_mode: "color_temp", color_temp_kelvin: 3000, rgb_color: [255, 180, 107] }), "sensor.temp": e("unavailable") }, defs);
  assert.equal(s.lights["light.a"].color, null);
  assert.equal(s.lights["light.a"].kelvin, 3000);
  assert.deepEqual(s.sensors, {});
  assert.equal(s.heating["climate.h"].on, false);
});

test("washer time as a timestamp", () => {
  const now = Date.parse("2026-01-01T10:00:00Z");
  assert.equal(minutesLeft(e("2026-01-01T10:30:00Z", { device_class: "timestamp" }), now), 30);
  assert.equal(minutesLeft(e("2026-01-01T09:30:00Z", { device_class: "timestamp" }), now), null);
});
