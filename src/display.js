import { badge, dvd } from "./sprite.js";

const SPECTRUM = [
  "#FF5475", "#FF7260", "#FF9650", "#FFC452", "#F5EB62",
  "#B7F079", "#73ED99", "#5BECBF", "#51DFEE", "#63B9FF",
  "#8A9CFF", "#A584FF", "#C67BFA", "#EA7CE2", "#FF83B4",
];
const INKS = "ABCDEFGHIJKLMNO";
const SOFT_INKS = "abcdefghijklmno";
const BASE = "! XPM2\n";
const MASK = ". c none\n# c #000\n";
const WHITE = "+ c #FFF\n";
const SOFT_WHITE = "~ c #808080\n";
const GLINT = "@ c #FFF\n";

export const width = dvd[0].length;
export const height = dvd.length;
export const colorCount = SPECTRUM.length;

function dim(color) {
  const hex = Number.parseInt(color.slice(1), 16);
  const half = (hex & 0xFEFEFE) >> 1;
  return "#" + half.toString(16).padStart(6, "0");
}
const softSpectrum = SPECTRUM.map(dim);
const palettes = SPECTRUM.map((_, shift) => {
  let solid = MASK;
  let soft = "";
  for (let i = 0; i < colorCount; i++) {
    const color = (i + shift * 4) % colorCount;
    solid += INKS[i] + " c " + SPECTRUM[color] + "\n";
    soft += SOFT_INKS[i] + " c " + softSpectrum[color] + "\n";
  }
  return { solid, soft: solid + soft };
});

function masks(sprite, half) {
  const columns = width + Number(half);
  const whiteRows = [];
  const rainbowRows = [];

  for (const row of sprite) {
    let mono = "";
    let color = "";
    for (let x = 0; x < columns; x++) {
      const right = row[x];
      const left = half ? row[x - 1] : right;
      const count = Number(left === "+") + Number(right === "+");
      if (count === 0) {
        const pixel = left === "#" || right === "#" ? "#" : ".";
        mono += pixel;
        color += pixel;
      } else {
        // Mix adjacent pixels at the half step. Keep glyph interiors crisp at whole pixels.
        const band = Math.min(colorCount - 1, Math.floor(x * colorCount / width));
        mono += count === 2 ? "+" : "~";
        color += count === 2 ? INKS[band] : SOFT_INKS[band];
      }
    }
    whiteRows.push(mono);
    rainbowRows.push(color);
  }
  return { columns, whiteRows, rainbowRows };
}

function xpm(columns, palette, inkCount, rows) {
  return BASE + columns + " " + height + " " + inkCount + " 1\n" + palette + rows;
}

function addGlint(rows, corner, ink) {
  const bottom = corner >= 2;
  const right = corner % 2 === 1;
  const offset = (bottom ? (height - 1) * (width + 1) : 0) + (right ? width - 1 : 0);
  return rows.slice(0, offset) + ink + rows.slice(offset + 1);
}

function makeStyle(sprite) {
  const sharp = masks(sprite, false);
  const half = masks(sprite, true);
  const whiteRows = sharp.whiteRows.join("\n");
  const rainbowRows = sharp.rainbowRows.join("\n");
  const softRainbowRows = half.rainbowRows.join("\n");
  const white = xpm(width, MASK + WHITE, 3, whiteRows);
  const softWhite = xpm(half.columns, MASK + WHITE + SOFT_WHITE, 4, half.whiteRows.join("\n"));
  let phase = -1;
  let tinted;
  let softTinted;

  return {
    bitmap(paint, shifted, light) {
      if (paint < 0) {
        if (light >= 0) return xpm(width, MASK + WHITE, 3, addGlint(whiteRows, light, "+"));
        return shifted ? softWhite : white;
      }

      // Each style keeps only its current pair of rainbow bitmaps.
      const palette = palettes[paint];
      if (paint !== phase) {
        tinted = xpm(width, palette.solid, colorCount + 2, rainbowRows);
        softTinted = xpm(half.columns, palette.soft, colorCount * 2 + 2, softRainbowRows);
        phase = paint;
      }
      if (light >= 0) {
        return xpm(width, palette.solid + GLINT, colorCount + 3, addGlint(rainbowRows, light, "@"));
      }
      return shifted ? softTinted : tinted;
    },
  };
}

export const styles = { dvd: makeStyle(dvd), badge: makeStyle(badge) };
