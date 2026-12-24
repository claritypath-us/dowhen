/** The colour of the sky, for painting calendar days. */

/** Sun height in degrees, and the sky's red, green and blue then. */
const STOPS: [number, [number, number, number]][] = [
  [-18, [27, 35, 66]], [-12, [41, 50, 92]], [-6, [88, 84, 134]], [-1, [226, 150, 132]], [4, [250, 212, 170]], [12, [221, 237, 243]], [35, [200, 230, 246]],
];

/** Sky colour for a Sun height, blended between the stops. */
export function skyColor(height: number): string {
  let [low, from] = STOPS[0] as (typeof STOPS)[number];
  let to = from;
  let share = 0;
  for (const [at, color] of STOPS) {
    if (height < at) { to = color; share = Math.max(0, (height - low) / (at - low)); break; }
    [low, from, to] = [at, color, color];
  }
  return `rgb(${from.map((c, i) => Math.round(c + ((to[i] ?? c) - c) * share)).join(' ')})`;
}

/** A day's sky from its first hour to its last, as a CSS gradient. */
export const skyGradient = (heights: number[]): string =>
  heights.length < 2 ? '#dfe9ee' : `linear-gradient(${heights.map((h, i) => `${skyColor(h)} ${(((i + 0.5) / 24) * 100).toFixed(1)}%`).join(', ')})`;
