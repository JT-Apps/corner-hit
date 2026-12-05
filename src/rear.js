import { TIMER_DURATION_MS } from "./timer.js";

const CENTER = 74;
const CORNER_ARM = ["+......", "......+"];
const CORNER_EDGE = "+++++++";
const PROGRESS_WIDTH = 60;
const TIMER_SECONDS = TIMER_DURATION_MS / 1000;

function label(id, text, font, x, y, color, align = "center") {
  return { id, type: "text", display: "back", text, font, x, y, align, color };
}

function cornerMark(index, lastCorner, visible) {
  const right = index % 2;
  const bottom = index >= 2;
  const rows = Array(7).fill(CORNER_ARM[right]);
  rows[bottom ? 6 : 0] = CORNER_EDGE;
  const ink = index === lastCorner ? "#CCC" : "#333";
  return {
    id: "rear-corner-" + index,
    type: "xpmbitmap",
    display: "back",
    align: "top_left",
    x: right ? 127 : 14,
    y: bottom ? 61 : 13,
    opacity: visible ? 100 : 0,
    data: "! XPM2\n7 7 2 1\n. c none\n+ c " + ink + "\n" + rows.join("\n"),
  };
}

function progressBar(timer) {
  const lit = progressColumns(timer ? timer.seconds : TIMER_SECONDS);
  const row = "+".repeat(lit) + ".".repeat(PROGRESS_WIDTH - lit);
  return {
    id: "rear-progress",
    type: "xpmbitmap",
    display: "back",
    align: "top_left",
    x: CENTER - PROGRESS_WIDTH / 2,
    y: 45,
    opacity: timer ? 100 : 0,
    data: "! XPM2\n" + PROGRESS_WIDTH + " 2 2 1\n. c #333\n+ c #BBB\n" + row + "\n" + row,
  };
}

function progressColumns(seconds) {
  return Math.floor((TIMER_SECONDS - seconds) * PROGRESS_WIDTH / TIMER_SECONDS);
}

function timeLabel(text) {
  return label("rear-clock", text, "extra_large", CENTER, 33, "#EEEEEEFF");
}

export function rearTimerTick(timer, previousSeconds) {
  const elements = [timeLabel(timer.text)];
  if (progressColumns(timer.seconds) !== progressColumns(previousSeconds)) {
    elements.push(progressBar(timer));
  }
  return elements;
}

export function rearElements(clockText, lastHitText, corner, timer = null) {
  const guide = timer && (timer.done ? "HOLD START TO DISMISS" : "HOLD START TO CANCEL");
  return [
    timeLabel(timer ? timer.text : clockText || "--:--"),
    label("rear-last-label", guide || "LAST HIT", "small", timer ? CENTER : 79,
      56, "#888888FF", timer ? "center" : "mid_right"),
    label("rear-last-time", timer ? " " : lastHitText || "--:--", "small", 84, 56, "#BBBBBBFF", "mid_left"),
    ...[0, 1, 2, 3].map((index) => cornerMark(index, corner, !timer)),
    progressBar(timer),
  ];
}
