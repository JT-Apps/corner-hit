import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";

const NOW = 1796486400000;
const OK = { ok: true, status: 200 };
let instance = 0;

async function launch(t, initialStorage = []) {
  const stored = new Map(initialStorage);
  const drawn = new Set();
  const requests = [];
  let onInput;
  let scheduledFrame;
  let completion;
  let now = NOW;

  for (const [name, value] of Object.entries({
    listen: (_, handler) => {
      onInput = handler;
      return () => { onInput = undefined; };
    },
    localStorage: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value),
    },
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else delete globalThis[name];
    });
  }

  t.mock.method(Date, "now", () => now);
  t.mock.method(globalThis, "setTimeout", (callback) => {
    scheduledFrame = callback;
    return 1;
  });
  t.mock.method(globalThis, "clearTimeout", () => { scheduledFrame = undefined; });
  t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", (url, options) => {
    if (url.endsWith("/time")) {
      return Promise.resolve({ ok: true, json: () => ({ timestamp: "2026-12-05T12:00:00Z" }) });
    }
    const { elements, element_ids: ids } = JSON.parse(options.body);
    requests.push({ method: options.method, ids });
    const apply = () => {
      if (options.method === "POST") {
        for (const element of elements) drawn.add(element.id);
      } else if (ids === undefined) {
        drawn.clear();
      } else {
        if (!ids.every((id) => drawn.has(id))) return { ok: false, status: 400 };
        for (const id of ids) drawn.delete(id);
      }
      return OK;
    };
    if (!completion || options.method !== "POST") return Promise.resolve(apply());
    const pending = completion;
    completion = undefined;
    return pending.promise.then((result) => {
      if (result === "applied") {
        apply();
        throw new Error("Connection closed before the response arrived");
      }
      return result;
    });
  });
  await import(`../src/main.js?runtime=${++instance}`);
  await setImmediate();
  return {
    stored,
    drawn,
    requests,
    start: (action) => onInput({ key: "start", action }),
    deferDraw: () => {
      const { promise, resolve } = Promise.withResolvers();
      completion = { promise };
      return resolve;
    },
    async frame() {
      now += 32;
      scheduledFrame();
      await setImmediate();
    },
  };
}

test("the timer survives an immediate stop during its first or last redraw", async (t) => {
  const app = await launch(t);
  app.deferDraw();
  app.start("long");
  assert.equal(app.stored.get("timer-deadline"), String(NOW + 300000));
  app.start("long");
  assert.equal(app.stored.get("timer-deadline"), "");
});

test("the clock and timer repaint after another canvas takes ownership", async (t) => {
  const app = await launch(t, [["clock", "1"]]);
  app.start("long");
  await setImmediate();
  assert.ok(app.drawn.has("clock") && app.drawn.has("rear-progress"));
  const finish = app.deferDraw();
  for (let index = 0; index < 3 && app.drawn.size > 0; index += 1) {
    const count = app.requests.length;
    await app.frame();
    if (app.requests.length > count) app.drawn.clear();
  }
  assert.equal(app.drawn.size, 0);
  finish({ ok: false, status: 409 });
  await setImmediate();
  for (let index = 0; index < 3; index += 1) await app.frame();
  assert.ok(app.drawn.has("clock") && app.drawn.has("rear-progress") && app.drawn.has("logo"));
});

for (const result of [{ ok: false, status: 503 }, "applied"]) {
  const description = typeof result === "string" ? "applied without a response" : "rejected";
  test(`the rear returns to stock when a timer draw is ${description} before cancel`, async (t) => {
    const app = await launch(t);
    const finish = app.deferDraw();
    app.start("long");
    app.start("long");
    finish(result);
    await setImmediate();
    for (let index = 0; index < 3; index += 1) await app.frame();
    assert.deepEqual([...app.drawn], ["logo"]);
    const completed = app.requests.length;
    for (let index = 0; index < 4; index += 1) await app.frame();
    assert.ok(app.requests.slice(completed).every(({ method }) => method === "POST"));
  });
}
