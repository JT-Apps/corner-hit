import assert from "node:assert/strict";
import { test } from "node:test";
import { rearElements, rearTimerTick } from "../src/rear.js";
import { TIMER_DURATION_MS, timerView } from "../src/timer.js";

const start = Date.UTC(2026, 11, 5, 18);
const deadline = start + TIMER_DURATION_MS;
const clock = () => rearElements("10:00", "09:59", 2);
const timer = (elapsed) => rearElements("10:00", "09:59", 2, timerView(deadline, start + elapsed));
const byId = (elements, id) => elements.find((element) => element.id === id);

test("clock, countdown, and Done keep a stable set of rear-only draw IDs", () => {
  const layout = clock();
  assert.equal(new Set(layout.map(({ id }) => id)).size, layout.length);
  const signature = (elements) => elements.map(({ id, type, display }) => [id, type, display]);
  for (const elapsed of [0, 1000, 150000, 300000]) {
    assert.deepEqual(signature(timer(elapsed)), signature(layout));
  }
  assert.ok(layout.every(({ display }) => display === "back"));
  assert.equal(byId(layout, "rear-clock").text, "10:00");
  assert.equal(byId(layout, "rear-last-time").text, "09:59");
  assert.equal(byId(layout, "rear-progress").opacity, 0);
});

test("the timer shows elapsed progress and switches from Cancel to Dismiss at zero", () => {
  for (const [elapsed, text, lit] of [[0, "05:00", 0], [150000, "02:30", 30], [300000, "DONE", 60]]) {
    const elements = timer(elapsed);
    const progress = byId(elements, "rear-progress");
    const [signature, size, , , ...rows] = progress.data.split("\n");
    assert.equal(signature, "! XPM2");
    assert.equal(size, "60 2 2 1");
    assert.equal(progress.opacity, 100);
    assert.deepEqual(rows, Array(2).fill("+".repeat(lit) + ".".repeat(60 - lit)));
    assert.equal(byId(elements, "rear-clock").text, text);
    assert.equal(byId(elements, "rear-last-time").text, " ");
    assert.equal(byId(elements, "rear-last-label").text,
      text === "DONE" ? "HOLD START TO DISMISS" : "HOLD START TO CANCEL");
  }
});

test("a running timer only redraws its changing text and progress columns", () => {
  const oneSecond = timerView(deadline, start + 1000);
  const fiveSeconds = timerView(deadline, start + 5000);
  assert.deepEqual(rearTimerTick(oneSecond, 300), [byId(timer(1000), "rear-clock")]);
  assert.deepEqual(rearTimerTick(fiveSeconds, 296), [
    byId(timer(5000), "rear-clock"), byId(timer(5000), "rear-progress"),
  ]);
});
