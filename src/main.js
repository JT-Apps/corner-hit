import manifest from "./appmeta/manifest.json";
import { hitTimeText, parseDeviceTime, readHit } from "./clock.js";
import { createMotion } from "./motion.js";
import { colorCount, height, styles, width } from "./display.js";
import { rearElements } from "./rear.js";

const API = "http://localhost/api/";
const DISPLAY_WIDTH = 72;
const DISPLAY_HEIGHT = 16;
const FRAME_MS = 32;
const motion = createMotion(DISPLAY_WIDTH - width, DISPLAY_HEIGHT - height, colorCount);

function readStored(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The state still works for this session if storage is unavailable.
  }
}

let rainbow = readStored("rainbow") === "1";
let clockOn = readStored("clock") === "1";
let useBadge = readStored("badge") === "1";
let clockText = "";
let clockOffset = null;
let lastHit = readHit(readStored("last-hit"));
let lastHitText = null;
let hitToSave = false;
let refreshClockAt = 0;
let readingClock = false;
let lastTick = Date.now();
let timer;
let stopped = false;
let drawing = false;
let queued = false;
let preferencesToSave;
let sentLogo = "";
let sentClock = null;
let sentRear = null;
let clockIds = null;
let reportedError = false;

async function readClock() {
  readingClock = true;
  refreshClockAt = Date.now() + 5000;
  try {
    const response = await fetch(API + "time");
    if (!response.ok) return;
    const value = await response.json();
    const local = parseDeviceTime(value.timestamp);
    if (local) {
      const changed = clockText !== local.text || clockOffset !== local.offset;
      clockText = local.text;
      clockOffset = local.offset;
      if (changed) lastHitText = hitTimeText(lastHit, clockOffset);
      refreshClockAt = Date.now() + Math.min(30000, (60 - local.seconds) * 1000);
      if (changed && clockOn) wake();
    }
  } catch {
    // Retain the last known time and try again shortly.
  } finally {
    readingClock = false;
  }
}

function wake() {
  if (stopped) return;
  if (drawing) {
    queued = true;
    return;
  }
  if (timer !== undefined) clearTimeout(timer);
  frame();
}

function preferenceChanged(key, enabled) {
  if (!preferencesToSave) preferencesToSave = {};
  preferencesToSave[key] = enabled;
  wake();
}

function saveState() {
  if (preferencesToSave) {
    for (const key of Object.keys(preferencesToSave)) {
      writeStored(key, preferencesToSave[key] ? "1" : "0");
    }
    preferencesToSave = undefined;
  }
  if (hitToSave) {
    writeStored("last-hit", JSON.stringify(lastHit));
    hitToSave = false;
  }
}

async function frame() {
  timer = undefined;
  if (stopped) return;
  drawing = true;
  queued = false;
  const now = Date.now();
  const position = motion.step(Math.min(140, Math.max(0, now - lastTick)));
  lastTick = now;
  if (position.strike >= 0) {
    lastHit = { corner: position.strike, at: now };
    lastHitText = hitTimeText(lastHit, clockOffset);
    hitToSave = true;
  }

  const elements = [];
  const nextClock = clockOn ? clockText : null;
  if (nextClock !== null && nextClock !== sentClock) {
    elements.push({
      id: "clock", type: "text", align: "center", font: "tiny",
      x: 61, y: 8, z_index: 0, color: "#454545FF", text: nextClock || " ",
    });
  }
  const lastCorner = lastHit ? lastHit.corner : -1;
  const nextRear = clockOn ? nextClock + "|" + lastHitText + "|" + lastCorner : null;
  if (nextRear !== null && nextRear !== sentRear) {
    const rear = rearElements(nextClock, lastHitText, lastCorner);
    if (clockIds === null) clockIds = ["clock", ...rear.map((element) => element.id)];
    elements.push(...rear);
  }
  const clearClock = nextClock === null && clockIds !== null;

  const paint = rainbow ? position.color : -1;
  const nextLogo = position.x2 + "," + position.y + "," + paint + "," + useBadge + "," + position.light;
  if (nextLogo !== sentLogo) {
    const style = useBadge ? styles.badge : styles.dvd;
    elements.push({
      id: "logo", type: "xpmbitmap", align: "top_left",
      x: Math.floor(position.x2 / 2), y: position.y, z_index: 1,
      data: style.bitmap(paint, position.x2 % 2, position.light),
    });
  }

  try {
    if (elements.length !== 0) {
      const response = await fetch(API + "display/draw", {
        method: "POST",
        body: JSON.stringify({ application_name: manifest.id, elements }),
      });
      if (!response.ok) throw new Error("Display returned HTTP " + response.status);
      sentLogo = nextLogo;
      if (nextClock !== null) {
        sentClock = nextClock;
        sentRear = nextRear;
      }
    }
    if (clearClock) {
      const response = await fetch(API + "display/draw", {
        method: "DELETE",
        body: JSON.stringify({ application_name: manifest.id, element_ids: clockIds }),
      });
      if (!response.ok) throw new Error("Clock clear returned HTTP " + response.status);
      clockIds = null;
      sentClock = null;
      sentRear = null;
    }
    reportedError = false;
  } catch (error) {
    if (!reportedError) {
      console.error("Corner Hit: " + String(error));
      reportedError = true;
    }
  }

  drawing = false;
  if (stopped) return;
  if (queued) {
    frame();
    return;
  }
  saveState();
  timer = setTimeout(frame, Math.max(3, FRAME_MS - (Date.now() - now)));
  // A clock read can run while the next frame is waiting to be drawn.
  if (clockOn && !readingClock && now >= refreshClockAt) readClock();
}

const unbind = listen("input", (event) => {
  if (event.key === "encoder") {
    if (event.action === "clockwise" && !useBadge) {
      useBadge = true;
      preferenceChanged("badge", useBadge);
    } else if (event.action === "counterclockwise" && useBadge) {
      useBadge = false;
      preferenceChanged("badge", useBadge);
    }
    return;
  }
  if (event.action !== "short") return;
  if (event.key === "ok") {
    rainbow = !rainbow;
    preferenceChanged("rainbow", rainbow);
  } else if (event.key === "start") {
    clockOn = !clockOn;
    refreshClockAt = 0;
    preferenceChanged("clock", clockOn);
  } else if (event.key === "back") {
    stopped = true;
    if (timer !== undefined) clearTimeout(timer);
    saveState();
    unbind();
  }
});

frame();
