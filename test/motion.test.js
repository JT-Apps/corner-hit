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
      assert.ok(frame.y >= 0 && frame.y <= maxY);
      assert.ok(Math.abs(frame.x2 - previous.x2) <= 4);
      assert.ok(Math.abs(frame.y - previous.y) <= 2);
      assert.ok(frame.color >= 0 && frame.color < colorCount);

      const onBothEdges = (frame.x2 === 0 || frame.x2 === maxX * 2)
        && (frame.y === 0 || frame.y === maxY);
      assert.equal(onBothEdges, frame.corner);
      const cornerIndex = frame.corner ? (frame.y === 0 ? 0 : 2) + (frame.x2 === 0 ? 0 : 1) : -1;
      if (frame.light >= 0) {
        assert.equal(frame.corner, true);
        assert.equal(frame.light, cornerIndex);
      }
      assert.equal(frame.strike, previous.corner ? -1 : cornerIndex);

      if (frame.corner && !previous.corner) {
        assert.ok(t - lastHit >= 50000 && t - lastHit <= 133000);
        times.add(Math.floor((t - lastHit) / 1000));
        seen.add(frame.x2 + "," + frame.y);
        lastHit = t;
        hitCount++;
      }
      if (frame.corner) heldFor += delta;
      if (previous.corner && !frame.corner) {
        assert.ok(heldFor >= 190 && heldFor <= 350);
        heldFor = 0;
      }
      previous = frame;
    }
    assert.ok(hitCount >= 2);
  }
  assert.equal(seen.size, 4);
  assert.ok(times.size >= 40);
});

test("a strike lights for 200 ms, holds for 270 ms, and rebounds without another strike", () => {
  const motion = createMotion(maxX, maxY, colorCount, seeded(27));
  let arrival = motion.step(0);
  for (let t = 0; arrival.strike === -1 && t < 133000; t++) arrival = motion.step(1);
  assert.ok(arrival.strike >= 0);
  assert.equal(arrival.light, arrival.strike);
  assert.equal(motion.step(0).strike, -1);
  assert.equal(motion.step(199).light, arrival.strike);
  const afterLight = motion.step(1);
  assert.equal(afterLight.light, -1);
  assert.equal(afterLight.corner, true);
  assert.equal(motion.step(69).corner, true);
  const rebound = motion.step(1);
  assert.equal(rebound.corner, false);
  assert.equal(rebound.light, -1);
  assert.equal(rebound.strike, -1);
  assert.ok(rebound.x2 !== arrival.x2 || rebound.y !== arrival.y);
});

function readXpm(xpm, phase) {
  const [signature, header, ...body] = xpm.split("\n");
  const [columns, rows, inks, charsPerPixel] = header.split(" ").map(Number);
  assert.equal(signature, "! XPM2");
  assert.equal(columns, width + phase);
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
  return pixels;
}

test("both styles have valid palettes at whole- and half-pixel positions", () => {
  assert.notEqual(styles.dvd.bitmap(-1, 0, -1), styles.badge.bitmap(-1, 0, -1));
  for (const { bitmap } of Object.values(styles)) {
    const paints = new Set();
    for (let paint = -1; paint < colorCount; paint++) {
      paints.add(bitmap(paint, 0, -1));
      for (let phase = 0; phase < 2; phase++) readXpm(bitmap(paint, phase, -1), phase);
    }
    assert.equal(paints.size, colorCount + 1);
  }
});

test("horizontal interpolation conserves white coverage in both phases", () => {
  const coverage = { "~": 1, "+": 2, "#": 0, ".": 0 };
  for (const { bitmap } of Object.values(styles)) {
    const sums = [];
    for (let phase = 0; phase < 2; phase++) {
      const pixels = readXpm(bitmap(-1, phase, -1), phase).join("");
      sums.push([...pixels].reduce((sum, pixel) => sum + coverage[pixel], 0));
    }
    assert.ok(sums[0] > 0);
    assert.ok(sums.every((sum) => sum === sums[0]));
  }
});

test("the hit mark lights the exact corner and its two edge neighbors", () => {
  for (const { bitmap } of Object.values(styles)) {
    for (let paint = -1; paint < colorCount; paint++) {
      const resting = readXpm(bitmap(paint, 0, -1), 0).join("");
      for (let corner = 0; corner < 4; corner++) {
        const bitmapData = bitmap(paint, 0, corner);
        const hit = readXpm(bitmapData, 0).join("");
        const bottom = corner >= 2;
        const right = corner % 2 === 1;
        const offset = (bottom ? (height - 1) * width : 0) + (right ? width - 1 : 0);
        const mark = new Set([offset, offset + (right ? -1 : 1), offset + (bottom ? -width : width)]);
        const ink = paint < 0 ? "+" : "@";
        assert.equal(resting[offset], ".");
        assert.match(bitmapData, paint < 0 ? /^\+ c #FFF$/m : /^@ c #FFF$/m);
        for (let index = 0; index < hit.length; index++) {
          assert.equal(hit[index], mark.has(index) ? ink : resting[index]);
        }
      }
    }
  }
});
