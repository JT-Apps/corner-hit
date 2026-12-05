import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { colorCount, height, styles, width } from "../src/display.js";
import { createMotion } from "../src/motion.js";
import { generatedDisplayData } from "../tools/display-assets.mjs";

const maxX = 72 - width;
const maxY = 16 - height;

test("the generated display masks match the editable artwork", () => {
  const data = new URL("../src/display-data.js", import.meta.url);
  assert.equal(readFileSync(data, "utf8"), generatedDisplayData());
});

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
      assert.ok(frame.x2 >= 0 && frame.x2 <= maxX * 2);
      assert.ok(frame.y2 >= 0 && frame.y2 <= maxY * 2);
      assert.ok(Math.abs(frame.x2 - previous.x2) <= 4);
      assert.ok(Math.abs(frame.y2 - previous.y2) <= 3);
      assert.ok(frame.color >= 0 && frame.color < colorCount);

      const onBothEdges = (frame.x2 === 0 || frame.x2 === maxX * 2)
        && (frame.y2 === 0 || frame.y2 === maxY * 2);
      assert.equal(onBothEdges, frame.corner);
      if (frame.light >= 0) {
        assert.equal(frame.corner, true);
        assert.equal(frame.light, (frame.y2 === 0 ? 0 : 2) + (frame.x2 === 0 ? 0 : 1));
      }

      if (frame.corner && !previous.corner) {
        assert.ok(t - lastHit >= 50000 && t - lastHit <= 133000);
        times.add(Math.floor((t - lastHit) / 1000));
        seen.add(frame.x2 + "," + frame.y2);
        lastHit = t;
        hitCount++;
      }
      if (frame.corner) heldFor += delta;
      if (previous.corner && !frame.corner) {
        assert.ok(heldFor >= 150 && heldFor <= 305);
        assert.equal(previous.light, -1);
        heldFor = 0;
      }
      previous = frame;
    }
    assert.ok(hitCount >= 2);
  }
  assert.equal(seen.size, 4);
  assert.ok(times.size >= 40);
});

function readXpm(xpm, phase) {
  const [signature, header, ...body] = xpm.split("\n");
  const [columns, rows, inks, charsPerPixel] = header.split(" ").map(Number);
  assert.equal(signature, "! XPM2");
  assert.equal(columns, width + phase % 2);
  assert.equal(rows, height + Math.floor(phase / 2));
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
  return pixels;
}

test("both styles have valid palettes at whole- and half-pixel positions", () => {
  assert.notEqual(styles.dvd.bitmap(-1, 0, -1), styles.badge.bitmap(-1, 0, -1));
  for (const { bitmap } of Object.values(styles)) {
    const paints = new Set();
    for (let paint = -1; paint < colorCount; paint++) {
      paints.add(bitmap(paint, 0, -1));
      for (let phase = 0; phase < 4; phase++) readXpm(bitmap(paint, phase, -1), phase);
    }
    assert.equal(paints.size, colorCount + 1);
  }
});

test("two-axis interpolation conserves white coverage in every phase", () => {
  const coverage = { "1": 1, "2": 2, "3": 3, "+": 4, "#": 0, ".": 0 };
  for (const { bitmap } of Object.values(styles)) {
    const sums = [];
    for (let phase = 0; phase < 4; phase++) {
      const pixels = readXpm(bitmap(-1, phase, -1), phase).join("");
      sums.push([...pixels].reduce((sum, pixel) => sum + coverage[pixel], 0));
    }
    assert.ok(sums[0] > 0);
    assert.ok(sums.every((sum) => sum === sums[0]));
  }
});

test("the hit flash lights just the contacted corner pixel in both palettes", () => {
  for (const { bitmap } of Object.values(styles)) {
    for (const paint of [-1, 0]) {
      const resting = readXpm(bitmap(paint, 0, -1), 0).join("");
      for (let corner = 0; corner < 4; corner++) {
        const hit = readXpm(bitmap(paint, 0, corner), 0).join("");
        const offset = (corner >= 2 ? (height - 1) * width : 0) + (corner % 2 ? width - 1 : 0);
        assert.equal(resting[offset], ".");
        assert.equal(hit[offset], paint < 0 ? "+" : "@");
        assert.equal(hit.slice(0, offset) + hit.slice(offset + 1),
          resting.slice(0, offset) + resting.slice(offset + 1));
      }
    }
  }
});
