const CENTER = 74;
const CORNER_ARM = ["+......", "......+"];
const CORNER_EDGE = "+++++++";

function label(id, text, font, x, y, color, align = "center") {
  return { id, type: "text", display: "back", text, font, x, y, align, color };
}

function cornerMark(index, lastCorner) {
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
    data: "! XPM2\n7 7 2 1\n. c none\n+ c " + ink + "\n" + rows.join("\n"),
  };
}

export function rearElements(clockText, lastHitText, corner) {
  return [
    label("rear-clock", clockText || "--:--", "extra_large", CENTER, 33, "#EEEEEEFF"),
    label("rear-last-label", "LAST HIT", "small", 79, 56, "#888888FF", "mid_right"),
    label("rear-last-time", lastHitText || "--:--", "small", 84, 56, "#BBBBBBFF", "mid_left"),
    ...[0, 1, 2, 3].map((index) => cornerMark(index, corner)),
  ];
}
