import { frames, height, paletteLayers, width } from "./display-data.js";

const BASE = "! XPM2\n";
const MASK = ". c none\n# c #000\n";
const GLINT = "@ c #FFF\n";

export { height, width };
export const colorCount = paletteLayers.length;

function xpm(columns, rows, palette, inkCount, pixels) {
  return BASE + columns + " " + rows + " " + inkCount + " 1\n" + palette + pixels;
}

function addGlint(rows, corner, ink) {
  const bottom = corner >= 2;
  const right = corner % 2 === 1;
  const offset = (bottom ? (height - 1) * (width + 1) : 0) + (right ? width - 1 : 0);
  return rows.slice(0, offset) + ink + rows.slice(offset + 1);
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
          return xpm(width, height, frame.whitePalette, 3, addGlint(frame.whiteRows, light, "+"));
        }
        return frame.white;
      }

      if (paint !== tint) {
        const [quarter, half, threeQuarters, full] = paletteLayers[paint];
        const both = MASK + quarter + half + threeQuarters + full;
        const single = MASK + half + full;
        palettes = [MASK + full, single, single, both];
        rainbow = [];
        tint = paint;
      }

      const palette = palettes[phase];
      if (light >= 0) {
        return xpm(width, height, palette + GLINT, frame.rainbowInkCount + 1,
          addGlint(frame.rainbowRows, light, "@"));
      }
      if (rainbow[phase] === undefined) {
        rainbow[phase] = xpm(frame.columns, frame.rows, palette, frame.rainbowInkCount, frame.rainbowRows);
      }
      return rainbow[phase];
    },
  };
}

export const styles = { dvd: makeStyle(frames.dvd), badge: makeStyle(frames.badge) };
