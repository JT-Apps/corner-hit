import { badge, dvd } from "./sprite.js";

const SPECTRUM = [
  "#FF5475", "#FF7260", "#FF9650", "#FFC452", "#F5EB62",
  "#B7F079", "#73ED99", "#5BECBF", "#51DFEE", "#63B9FF",
  "#8A9CFF", "#A584FF", "#C67BFA", "#EA7CE2", "#FF83B4",
];
const INKS = "ABCDEFGHIJKLMNO";

export const width = dvd[0].length;
export const height = dvd.length;
export const colorCount = SPECTRUM.length;

const base = "! XPM2\n";
const mask = ". c none\n# c #000000\n";

function makeStyle(sprite) {
  const white = base + width + " " + height + " 3 1\n" + mask + "+ c #FFFFFF\n" + sprite.join("\n");
  const gradientRows = sprite.map((row) => row.replace(/\+/g, (_, x) => {
    return INKS[Math.floor(x * INKS.length / width)];
  })).join("\n");
  const rainbows = SPECTRUM.map((_, shift) => {
    const colors = SPECTRUM.map((_, i) => {
      return INKS[i] + " c " + SPECTRUM[(i + shift * 4) % colorCount] + "\n";
    }).join("");
    return base + width + " " + height + " 17 1\n" + mask + colors + gradientRows;
  });
  return { white, rainbows };
}

export const styles = { dvd: makeStyle(dvd), badge: makeStyle(badge) };
