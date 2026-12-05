import manifest from "./appmeta/manifest.json";
import { createMotion } from "./motion.js";
import { colorCount, height, styles, width } from "./display.js";

const API = "http://localhost/api/";
const DISPLAY_WIDTH = 72;
const DISPLAY_HEIGHT = 16;
const FRAME_MS = 32;
const motion = createMotion(DISPLAY_WIDTH - width, DISPLAY_HEIGHT - height, colorCount);

function readPreference(key) {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writePreference(key, enabled) {
  try {
    localStorage.setItem(key, enabled ? "1" : "0");
  } catch {
    // The control still works for this session if storage is unavailable.
  }
}

let rainbow = readPreference("rainbow");
let clockOn = readPreference("clock");
let useBadge = readPreference("badge");
let clockText = " ";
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
let reportedError = false;

async function readClock() {
  readingClock = true;
  refreshClockAt = Date.now() + 5000;
  try {
    const response = await fetch(API + "time");
    if (!response.ok) return;
    const value = await response.json();
    const local = /T(\d{2}:\d{2}):(\d{2})/.exec(value.timestamp);
    if (local) {
      const changed = clockText !== local[1];
      clockText = local[1];
      refreshClockAt = Date.now() + Math.min(30000, (60 - Number(local[2])) * 1000);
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

function savePreferences() {
  if (!preferencesToSave) return;
  for (const key of Object.keys(preferencesToSave)) {
    writePreference(key, preferencesToSave[key]);
  }
  preferencesToSave = undefined;
}

async function frame() {
  timer = undefined;
  if (stopped) return;
  drawing = true;
  queued = false;
  const now = Date.now();
  const position = motion.step(Math.min(140, Math.max(0, now - lastTick)));
  lastTick = now;

  const elements = [];
  const nextClock = clockOn ? clockText : null;
  if (nextClock !== sentClock) {
    elements.push({
      id: "clock", type: "text", align: "center", font: "tiny",
      x: 61, y: 8, z_index: 0, color: "#454545FF", text: nextClock || " ",
    });
  }

  const paint = rainbow ? position.color : -1;
  const nextLogo = position.x2 + "," + position.y2 + "," + paint + "," + useBadge + "," + position.light;
  if (nextLogo !== sentLogo) {
    const style = useBadge ? styles.badge : styles.dvd;
    const phase = (position.y2 % 2) * 2 + position.x2 % 2;
    elements.push({
      id: "logo", type: "xpmbitmap", align: "top_left",
      x: Math.floor(position.x2 / 2), y: Math.floor(position.y2 / 2), z_index: 1,
      data: style.bitmap(paint, phase, position.light),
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
      sentClock = nextClock;
      reportedError = false;
    }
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
  savePreferences();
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
    savePreferences();
    unbind();
  }
});

frame();
