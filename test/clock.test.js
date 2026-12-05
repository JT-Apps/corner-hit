import assert from "node:assert/strict";
import { test } from "node:test";
import { hitTimeText, parseDeviceTime, readHit } from "../src/clock.js";

test("reads the device's wall-clock time and offset", () => {
  assert.deepEqual(parseDeviceTime("2026-12-04T20:55:29-08:00"), { text: "20:55", seconds: 29, offset: -480 });
  assert.deepEqual(parseDeviceTime("2026-12-05T09:30:05.250+05:30"), { text: "09:30", seconds: 5, offset: 330 });
  assert.deepEqual(parseDeviceTime("2026-12-05T04:00:00Z"), { text: "04:00", seconds: 0, offset: 0 });
  for (const bad of [null, "23:13", "2026-12-05T25:01:09Z", "2026-12-05T12:00:00+00:99"]) {
    assert.equal(parseDeviceTime(bad), null);
  }
});

test("restores a saved hit and formats it across midnight", () => {
  const record = { corner: 3, at: Date.UTC(2026, 11, 5, 2, 53, 59) };
  const hit = readHit(JSON.stringify(record));
  assert.deepEqual(hit, record);
  assert.equal(hitTimeText(hit, -480), "18:53");
  assert.equal(hitTimeText(hit, 345), "08:38");
  assert.equal(hitTimeText(hit, null), null);
  assert.equal(hitTimeText(null, 60), null);
});

test("ignores absent or invalid saved records", () => {
  for (const bad of [null, "", "null", "42", "{", "{}", '{"corner":4,"at":1}',
    '{"corner":2,"at":-1}', '{"corner":1,"at":"123"}', '{"corner":1,"at":2.5}']) {
    assert.equal(readHit(bad), null);
  }
});
