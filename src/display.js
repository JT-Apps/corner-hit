import { sprite } from "./sprite.js";

const SPECTRUM = [
  "#FF5475", "#FF7260", "#FF9650", "#FFC452", "#F5EB62",
  "#B7F079", "#73ED99", "#5BECBF", "#51DFEE", "#63B9FF",
  "#8A9CFF", "#A584FF", "#C67BFA", "#EA7CE2", "#FF83B4",
];
const INKS = "ABCDEFGHIJKLMNO";

export const width = sprite[0].length;
export const height = sprite.length;

const base = "! XPM2\n";
const mask = ". c none\n# c #000000\n";

const whiteRows = sprite.join("\n");
export const white = base + width + " " + height + " 3 1\n" + mask + "+ c #FFFFFF\n" + whiteRows;

const gradientRows = sprite.map((row) => row.replace(/\+/g, (_, x) => {
  return INKS[Math.floor(x * INKS.length / width)];
})).join("\n");

export const rainbows = SPECTRUM.map((_, shift) => {
  const colors = SPECTRUM.map((_, i) => {
    return INKS[i] + " c " + SPECTRUM[(i + shift * 4) % SPECTRUM.length] + "\n";
  }).join("");
  return base + width + " " + height + " 17 1\n" + mask + colors + gradientRows;
});
