import manifest from "./appmeta/manifest.json";
import { createMotion } from "./motion.js";
import { colorCount, height, styles, width } from "./display.js";

const API = "http://localhost/api/";
const DISPLAY_WIDTH = 72;
const DISPLAY_HEIGHT = 16;
const FRAME_MS = 40;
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
let lastTick = Date.now();
let timer;
let stopped = false;
let sentLogo = "";
let sentClock = null;
let reportedError = false;

async function readClock() {
  refreshClockAt = Date.now() + 5000;
  try {
    const response = await fetch(API + "time");
    if (!response.ok) return;
    const value = await response.json();
    const local = /T(\d{2}:\d{2}):(\d{2})/.exec(value.timestamp);
    if (local) {
      clockText = local[1];
      refreshClockAt = Date.now() + Math.min(30000, (60 - Number(local[2])) * 1000);
    }
  } catch {
    // Retain the last known time and try again shortly.
  }
}

async function frame() {
  timer = undefined;
  if (stopped) return;
  const now = Date.now();
  const position = motion.step(Math.min(140, Math.max(0, now - lastTick)));
  lastTick = now;

  if (clockOn && now >= refreshClockAt) await readClock();
  if (stopped) return;

  const elements = [];
  const nextClock = clockOn ? clockText : null;
  if (nextClock !== sentClock) {
    elements.push({
      id: "clock", type: "text", align: "center", font: "tiny",
      x: 61, y: 8, z_index: 0, color: "#454545FF", text: nextClock || " ",
    });
  }

  const paint = rainbow ? position.color : -1;
  const nextLogo = position.x + "," + position.y + "," + paint + "," + useBadge;
  if (nextLogo !== sentLogo) {
    const style = useBadge ? styles.badge : styles.dvd;
    elements.push({
      id: "logo", type: "xpmbitmap", align: "top_left",
      x: position.x, y: position.y, z_index: 1,
      data: rainbow ? style.rainbows[paint] : style.white,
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

  if (!stopped) timer = setTimeout(frame, Math.max(5, FRAME_MS - (Date.now() - now)));
}

const unbind = listen("input", (event) => {
  if (event.key === "encoder") {
    if (event.action === "clockwise" && !useBadge) {
      useBadge = true;
      writePreference("badge", useBadge);
    } else if (event.action === "counterclockwise" && useBadge) {
      useBadge = false;
      writePreference("badge", useBadge);
    }
    return;
  }
  if (event.action !== "short") return;
  if (event.key === "ok") {
    rainbow = !rainbow;
    writePreference("rainbow", rainbow);
  } else if (event.key === "start") {
    clockOn = !clockOn;
    refreshClockAt = 0;
    writePreference("clock", clockOn);
  } else if (event.key === "back") {
    stopped = true;
    if (timer !== undefined) clearTimeout(timer);
    unbind();
  }
});

frame();
