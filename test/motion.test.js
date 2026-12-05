import assert from "node:assert/strict";
import { test } from "node:test";
import { colorCount, height, styles, width } from "../src/display.js";
import { createMotion } from "../src/motion.js";

const maxX = 72 - width;
const maxY = 16 - height;

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

test("long runs reflect within the display and visit real corners at irregular intervals", () => {
  const seen = new Set();
  const times = new Set();
  for (let seed = 1; seed <= 64; seed++) {
    const random = seeded(seed);
    const motion = createMotion(maxX, maxY, colorCount, random);
    let previous = motion.step(0);
    let lastHit = 0;
    let hitCount = 0;
    let heldFor = 0;

    assert.equal(previous.corner, false);
    for (let t = 0; t < 295000;) {
      const delta = 26 + Math.floor(random() * 51);
      t += delta;
      const frame = motion.step(delta);
      assert.ok(frame.x >= 0 && frame.x <= maxX);
      assert.ok(frame.y >= 0 && frame.y <= maxY);
      assert.ok(Math.abs(frame.x - previous.x) <= 2);
      assert.ok(Math.abs(frame.y - previous.y) <= 2);
      assert.ok(frame.color >= 0 && frame.color < colorCount);

      const onBothEdges = (frame.x === 0 || frame.x === maxX)
        && (frame.y === 0 || frame.y === maxY);
      assert.equal(onBothEdges, frame.corner);

      if (frame.corner && !previous.corner) {
        assert.ok(t - lastHit >= 50000 && t - lastHit <= 133000);
        times.add(Math.floor((t - lastHit) / 1000));
        seen.add(frame.x + "," + frame.y);
        lastHit = t;
        hitCount++;
      }
      if (frame.corner) heldFor += delta;
      if (previous.corner && !frame.corner) {
        assert.ok(heldFor >= 150 && heldFor <= 305);
        heldFor = 0;
      }
      previous = frame;
    }
    assert.ok(hitCount >= 2);
  }
  assert.equal(seen.size, 4);
  assert.ok(times.size >= 40);
});

test("both styles fill the same bounce bounds and have valid white and rainbow masks", () => {
  assert.notEqual(styles.dvd.white, styles.badge.white);
  for (const { white, rainbows } of Object.values(styles)) {
    assert.equal(rainbows.length, colorCount);
    assert.equal(new Set(rainbows).size, colorCount);
    for (const xpm of [white, ...rainbows]) {
      const [signature, header, ...body] = xpm.split("\n");
      const [columns, rows, inks, charsPerPixel] = header.split(" ").map(Number);
      assert.equal(signature, "! XPM2");
      assert.equal(columns, width);
      assert.equal(rows, height);
      assert.equal(charsPerPixel, 1);
      assert.ok(inks <= 32);
      assert.equal(body.length, inks + rows);
      const alphabet = new Set(body.slice(0, inks).map((line) => line[0]));
      assert.equal(alphabet.size, inks);
      const pixels = body.slice(inks);
      const lit = /[^.#]/;
      assert.ok(lit.test(pixels[0]));
      assert.ok(lit.test(pixels.at(-1)));
      assert.ok(pixels.some((row) => lit.test(row[0])));
      assert.ok(pixels.some((row) => lit.test(row.at(-1))));
      for (const row of pixels) {
        assert.equal(row.length, columns);
        for (const ink of row) assert.ok(alphabet.has(ink));
      }
    }
  }
});
