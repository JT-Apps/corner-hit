import assert from "node:assert/strict";
import { test } from "node:test";
import { readTimerDeadline, rebaseTimer, TIMER_DONE, TIMER_DURATION_MS, timerView, toggleTimer } from "../src/timer.js";

const now = 1796428800000;

test("an idle timer starts at five minutes and an active timer toggles off", () => {
  assert.equal(TIMER_DURATION_MS, 300000);
  assert.equal(timerView(null, now), null);
  const deadline = toggleTimer(null, now);
  assert.equal(deadline, now + 300000);
  assert.deepEqual(timerView(deadline, now), { seconds: 300, text: "05:00", done: false });
  assert.equal(toggleTimer(deadline, now + 1000), null);
});

test("the remaining display rounds up to each whole second", () => {
  const deadline = toggleTimer(null, now);
  assert.deepEqual(timerView(deadline, now + 999), { seconds: 300, text: "05:00", done: false });
  assert.deepEqual(timerView(deadline, now + 1000), { seconds: 299, text: "04:59", done: false });
  assert.deepEqual(timerView(deadline, deadline - 1001), { seconds: 2, text: "00:02", done: false });
  assert.deepEqual(timerView(deadline, deadline - 1), { seconds: 1, text: "00:01", done: false });
  assert.deepEqual(timerView(deadline, deadline), { seconds: 0, text: "DONE", done: true });
});

test("a persisted expiration still shows Done and can be dismissed", () => {
  const deadline = toggleTimer(null, now);
  const resumed = readTimerDeadline(String(deadline));
  assert.equal(resumed, deadline);
  const later = deadline + 24 * 60 * 60 * 1000;
  assert.deepEqual(timerView(resumed, later), { seconds: 0, text: "DONE", done: true });
  assert.equal(toggleTimer(resumed, later), null);
});

test("clock jumps cannot make the timer exceed its full duration or go negative", () => {
  const deadline = toggleTimer(null, now);
  assert.deepEqual(timerView(deadline, now - 9 * TIMER_DURATION_MS), {
    seconds: 300,
    text: "05:00",
    done: false,
  });
  assert.deepEqual(timerView(deadline, deadline + 9 * TIMER_DURATION_MS), {
    seconds: 0,
    text: "DONE",
    done: true,
  });
});

test("a latched Done survives relaunch and clock rollback until dismissed", () => {
  const resumed = readTimerDeadline("done");
  assert.equal(resumed, TIMER_DONE);
  assert.deepEqual(timerView(resumed, -1), { seconds: 0, text: "DONE", done: true });
  assert.deepEqual(timerView(resumed, now), { seconds: 0, text: "DONE", done: true });
  assert.equal(toggleTimer(resumed, now), null);
});

test("a backward wall-clock change preserves an active timer's remaining time", () => {
  const deadline = toggleTimer(null, now);
  const midway = now + 150000;
  const jump = -3600000;
  const adjusted = rebaseTimer(deadline, midway + jump, jump);
  assert.equal(adjusted, deadline + jump);
  assert.deepEqual(timerView(adjusted, midway + jump), { seconds: 150, text: "02:30", done: false });
  assert.equal(rebaseTimer(deadline, midway, 1000), deadline);
});

test("a timer reopened after a large backward clock change has at most five minutes left", () => {
  const shifted = now - 3600000;
  const deadline = toggleTimer(null, now);
  assert.equal(rebaseTimer(deadline, shifted, 0), shifted + TIMER_DURATION_MS);
  assert.equal(rebaseTimer(null, shifted, -3600000), null);
  assert.equal(rebaseTimer(TIMER_DONE, shifted, -3600000), TIMER_DONE);
});

test("only positive, safely representable serialized integer deadlines are accepted", () => {
  for (const value of [null, undefined, 42, "", " ", "0", "-1", "1.5", "1e3", "0xff",
    "42x", "42\n", "42\n42", " 42 ", "+42", "042", "NaN", "Infinity", "9007199254740992"]) {
    assert.equal(readTimerDeadline(value), null, String(value));
  }
  assert.equal(readTimerDeadline(String(Number.MAX_SAFE_INTEGER)), Number.MAX_SAFE_INTEGER);
  assert.equal(readTimerDeadline("1"), 1);
});
