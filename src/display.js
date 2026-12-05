import { frames, height, paletteLayers, width } from "./display-data.js";

const BASE = "! XPM2\n";
const MASK = ". c none\n# c #000\n";
const GLINT = "@ c #FFF\n";

export { height, width };
export const colorCount = paletteLayers.length;

function xpm(columns, rows, palette, inkCount, pixels) {
  return BASE + columns + " " + rows + " " + inkCount + " 1\n" + palette + pixels;
}

function addCornerMark(rows, corner, ink) {
  const bottom = corner >= 2;
  const right = corner % 2 === 1;
  const stride = width + 1;
  const edgeRow = bottom ? (height - 1) * stride : 0;
  const horizontal = edgeRow + (right ? width - 2 : 0);
  const vertical = edgeRow + (bottom ? -stride : stride) + (right ? width - 1 : 0);
  const edge = rows.slice(0, horizontal) + ink + ink + rows.slice(horizontal + 2);
  return edge.slice(0, vertical) + ink + edge.slice(vertical + 1);
}

function makeStyle(sprite) {
  let tint = -1;
  let palettes = [];
  let rainbow = [];

  return {
    bitmap(paint, phase, light) {
      const frame = sprite[phase];
      if (paint < 0) {
        if (light >= 0) {
          return xpm(width, height, frame.whitePalette, 3, addCornerMark(frame.whiteRows, light, "+"));
        }
        return frame.white;
      }

      if (paint !== tint) {
        const [half, full] = paletteLayers[paint];
        palettes = [MASK + full, MASK + full + half];
        rainbow = [];
        tint = paint;
      }

      const palette = palettes[phase];
      if (light >= 0) {
        return xpm(width, height, palette + GLINT, frame.rainbowInkCount + 1,
          addCornerMark(frame.rainbowRows, light, "@"));
      }
      if (rainbow[phase] === undefined) {
        rainbow[phase] = xpm(frame.columns, height, palette, frame.rainbowInkCount, frame.rainbowRows);
      }
      return rainbow[phase];
    },
  };
}

export const styles = { dvd: makeStyle(frames.dvd), badge: makeStyle(frames.badge) };
