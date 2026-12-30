// The open-face dial is painted in the atlas's 60px coordinate system.
// Keep the hands on that same integer grid instead of rotating antialiased lines.
export const watchCenter = [29, 37];
const tau = 2 * Math.PI;
const dark = '#29251f';
const edge = '#67594c';
const secondsInk = '#ab362e';

/** @typedef {(x: number, y: number, color: string) => void} Plot */

function hand(turn, length, width, color, plot, tail = 0) {
  const angle = turn * tau;
  const [cx, cy] = watchCenter;
  const dx = Math.sin(angle), dy = -Math.cos(angle);
  for (let y = cy - length; y <= cy + length; y++) {
    for (let x = cx - length; x <= cx + length; x++) {
      const u = (x - cx) * dx + (y - cy) * dy;
      const v = (x - cx) * -dy + (y - cy) * dx;
      // Taper the long tip, leaving a stout shaft near the pin.
      const taper = u > length - 2 ? 0.52 : width;
      if (u >= -tail - 0.35 && u <= length + 0.35 && Math.abs(v) <= taper) plot(x, y, color);
    }
  }
  // All 60 discrete positions have an unambiguous terminal pixel.
  plot(Math.round(cx + length * dx), Math.round(cy + length * dy), color);
}

/** Draw a snapshot of local time, with a discrete, one-second tick. */
/** @param {Date} date @param {Plot} plot @param {boolean} [showSeconds] */
export function watchHands(date, plot, showSeconds = true) {
  const seconds = date.getSeconds();
  const minutes = date.getMinutes();
  const hours = date.getHours() % 12;
  hand((hours + minutes / 60) / 12, 7, 1.12, dark, plot);
  hand(minutes / 60, 10, 0.74, dark, plot);
  if (showSeconds) hand(seconds / 60, 13, 0.56, secondsInk, plot, 2);
  const [cx, cy] = watchCenter;
  plot(cx - 1, cy, edge);
  plot(cx + 1, cy, edge);
  plot(cx, cy - 1, edge);
  plot(cx, cy + 1, edge);
  plot(cx, cy, dark);
}
