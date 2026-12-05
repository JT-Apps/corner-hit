import manifest from "./appmeta/manifest.json" with { type: "json" };
import { hitTimeText, parseDeviceTime, readHit } from "./clock.js";
import { createMotion } from "./motion.js";
import { colorCount, height, styles, width } from "./display.js";
import { rearElements, rearTimerTick } from "./rear.js";
import { TIMER_DONE, readTimerDeadline, rebaseTimer, timerView, toggleTimer } from "./timer.js";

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
let timerDeadline = readTimerDeadline(readStored("timer-deadline"));
let clockText = "";
let clockOffset = null;
let lastHit = readHit(readStored("last-hit"));
let lastHitText = null;
let hitToSave = false;
let refreshClockAt = 0;
let readingClock = false;
let lastTick = Date.now();
let lastTimerTick = lastTick;
let frameTimeout;
let stopped = false;
let drawing = false;
let queued = false;
let storedChanges;
let sentLogo = "";
let sentClock = null;
let sentRear = null;
let sentTimerSeconds = null;
let clockAttached = false;
let rearIds = null;
let reportedError = false;

async function readClock() {
  const started = Date.now();
  readingClock = true;
  refreshClockAt = started + 5000;
  try {
    const response = await fetch(API + "time");
    if (!response.ok) return;
    const value = await response.json();
    if (Date.now() < started) {
      refreshClockAt = 0;
      return;
    }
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
  if (frameTimeout !== undefined) clearTimeout(frameTimeout);
  frame();
}

function remember(key, value) {
  if (!storedChanges) storedChanges = {};
  storedChanges[key] = value;
}

function preferenceChanged(key, enabled) {
  remember(key, enabled ? "1" : "0");
  wake();
}

function saveTimer(deadline) {
  timerDeadline = deadline;
  const stored = deadline === null ? "" : deadline === TIMER_DONE ? "done" : String(deadline);
  writeStored("timer-deadline", stored);
}

function saveState() {
  if (storedChanges) {
    for (const key of Object.keys(storedChanges)) {
      writeStored(key, storedChanges[key]);
    }
    storedChanges = undefined;
  }
  if (hitToSave) {
    writeStored("last-hit", JSON.stringify(lastHit));
    hitToSave = false;
  }
}

function invalidateDisplay() {
  sentLogo = "";
  sentClock = null;
  sentRear = null;
  sentTimerSeconds = null;
}

function clearElements(elementIds) {
  return fetch(API + "display/draw", {
    method: "DELETE",
    body: JSON.stringify({ application_name: manifest.id, element_ids: elementIds }),
  });
}

async function frame() {
  frameTimeout = undefined;
  if (stopped) return;
  drawing = true;
  queued = false;
  const now = Date.now();
  const elapsed = now - lastTick;
  const position = motion.step(Math.min(140, Math.max(0, elapsed)));
  lastTick = now;
  if (elapsed < 0) refreshClockAt = 0;
  const rebasedDeadline = rebaseTimer(timerDeadline, now, now - lastTimerTick);
  lastTimerTick = now;
  if (rebasedDeadline !== timerDeadline) saveTimer(rebasedDeadline);
  if (position.strike >= 0) {
    lastHit = { corner: position.strike, at: now };
    lastHitText = hitTimeText(lastHit, clockOffset);
    hitToSave = true;
  }

  const elements = [];
  const nextClock = clockOn ? clockText : null;
  if (nextClock !== null && nextClock !== sentClock) {
    clockAttached = true;
    elements.push({
      id: "clock", type: "text", align: "center", font: "tiny",
      x: 61, y: 8, z_index: 0, color: "#454545FF", text: nextClock || " ",
    });
  }
  const lastCorner = lastHit ? lastHit.corner : -1;
  const countdown = timerView(timerDeadline, now);
  if (countdown && countdown.done && timerDeadline !== TIMER_DONE) {
    saveTimer(TIMER_DONE);
  }
  let nextRear = null;
  if (countdown) nextRear = "timer|" + countdown.seconds;
  else if (clockOn) nextRear = "clock|" + nextClock + "|" + lastHitText + "|" + lastCorner;

  if (nextRear !== null && nextRear !== sentRear) {
    const rear = countdown && countdown.seconds > 0 && sentTimerSeconds > 0
      ? rearTimerTick(countdown, sentTimerSeconds)
      : rearElements(nextClock, lastHitText, lastCorner, countdown);
    if (rearIds === null) rearIds = rear.map((element) => element.id);
    elements.push(...rear);
  }
  const clearClock = nextClock === null && clockAttached;
  const clearRear = nextRear === null && rearIds !== null;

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
      if (!response.ok) {
        // A higher-priority canvas can replace all the app's visible elements.
        if (response.status === 409) invalidateDisplay();
        throw new Error("Display returned HTTP " + response.status);
      }
      sentLogo = nextLogo;
      if (nextClock !== null) sentClock = nextClock;
      if (nextRear !== null) {
        sentRear = nextRear;
        sentTimerSeconds = countdown ? countdown.seconds : null;
      }
    }
    if (!stopped && (clearClock || clearRear)) {
      const elementIds = clearClock ? ["clock"] : [];
      if (clearRear) elementIds.push(...rearIds);
      const response = await clearElements(elementIds);
      if (response.status === 400 && !stopped) {
        // A missing ID rejects the entire selective delete. Rebuild our own canvas.
        const reset = await clearElements();
        if (!reset.ok) throw new Error("Display reset returned HTTP " + reset.status);
        clockAttached = false;
        rearIds = null;
        invalidateDisplay();
      } else {
        if (!response.ok) throw new Error("Display clear returned HTTP " + response.status);
        if (clearClock) {
          clockAttached = false;
          sentClock = null;
        }
        if (clearRear) {
          rearIds = null;
          sentRear = null;
          sentTimerSeconds = null;
        }
      }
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
  const renderElapsed = Math.max(0, Date.now() - now);
  frameTimeout = setTimeout(frame, Math.max(3, FRAME_MS - renderElapsed));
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
  if (event.key === "start" && event.action === "long") {
    lastTimerTick = Date.now();
    saveTimer(toggleTimer(timerDeadline, lastTimerTick));
    wake();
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
    if (frameTimeout !== undefined) clearTimeout(frameTimeout);
    saveState();
    unbind();
  }
});

frame();
